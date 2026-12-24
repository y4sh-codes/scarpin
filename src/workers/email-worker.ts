import { setTimeout as delay } from "node:timers/promises";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { NodeSDK } from "@opentelemetry/sdk-node";
import { close as closeSentry } from "@sentry/node";
import { openDatabase } from "../db";
import { loadEmailWorkerEnv } from "../lib/env";
import { log } from "../lib/logger";
import { closeRedisConnection } from "../lib/redis";
import { startErrorReporting } from "../lib/sentry";
import { getSqsClient } from "../lib/sqs";
import {
  createEmailConsumer,
  verifyEmailRedrive,
} from "../modules/notifications/consumer";
import { createEmailProcessor } from "../modules/notifications/delivery";
import { createResendSender } from "../modules/notifications/provider";
import { dispatchNotification } from "../modules/notifications/service";

const env = loadEmailWorkerEnv();
const queue = getSqsClient(env);
try {
  await verifyEmailRedrive(queue, env.SQS_EMAIL_QUEUE_URL);
} catch {
  queue.destroy();
  // SDK responses may include the queue URL or account details.
  throw new Error(
    "Could not verify the email queue redrive policy. Check queue setup and permissions.",
  );
}

const database = openDatabase(env);
startErrorReporting(env.SENTRY_DSN);
let telemetry: NodeSDK | undefined;
if (env.OTEL_EXPORTER_OTLP_ENDPOINT) {
  const url = new URL(env.OTEL_EXPORTER_OTLP_ENDPOINT);
  url.pathname = `${url.pathname.replace(/\/$/, "")}/v1/traces`;
  telemetry = new NodeSDK({
    autoDetectResources: false,
    logRecordProcessors: [],
    serviceName: `${env.OTEL_SERVICE_NAME}-email-worker`,
    traceExporter: new OTLPTraceExporter({ url: url.href }),
  });
  telemetry.start();
}

const stop = new AbortController();
const active = new AbortController();
let drain: ReturnType<typeof setTimeout> | undefined;
let deadline: ReturnType<typeof setTimeout> | undefined;
function stopWorker() {
  if (stop.signal.aborted) return;
  stop.abort();
  drain = setTimeout(() => active.abort(), 8000).unref();
  deadline = setTimeout(() => {
    log("error", "email.shutdown_timeout");
    process.exit(1);
  }, 12_000).unref();
}
process.once("SIGINT", stopWorker);
process.once("SIGTERM", stopWorker);

const processJob = createEmailProcessor({
  database,
  redisUrl: env.REDIS_URL,
  appOrigin: env.APP_URL,
  from: env.NOTIFICATION_FROM_EMAIL,
  send: createResendSender(env.NOTIFICATION_PROVIDER_API_KEY),
});
const consume = createEmailConsumer(queue, env.SQS_EMAIL_QUEUE_URL, processJob);

async function runLoop(task: () => Promise<boolean>, failure: string) {
  while (!stop.signal.aborted) {
    let worked = false;
    try {
      worked = await task();
    } catch {
      if (!stop.signal.aborted) log("error", failure);
    }
    if (!worked && !stop.signal.aborted) {
      await delay(2000, undefined, { signal: stop.signal }).catch(
        (error: unknown) => {
          if (!stop.signal.aborted) throw error;
        },
      );
    }
  }
}

try {
  await Promise.all([
    runLoop(async () => {
      await consume(stop.signal, active.signal);
      return true;
    }, "email.poll_failed"),
    runLoop(
      () =>
        dispatchNotification(
          database,
          { client: queue, url: env.SQS_EMAIL_QUEUE_URL },
          stop.signal,
        ),
      "email.outbox_failed",
    ),
  ]);
} finally {
  stopWorker();
  queue.destroy();
  closeRedisConnection();
  await Promise.allSettled([
    database.close(),
    telemetry?.shutdown(),
    closeSentry(1000),
  ]);
  clearTimeout(drain);
  clearTimeout(deadline);
}
