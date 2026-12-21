import { setTimeout as delay } from "node:timers/promises";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { NodeSDK } from "@opentelemetry/sdk-node";
import { close as closeSentry } from "@sentry/node";
import { z } from "zod";
import { openDatabase } from "../db";
import { loadRuntimeEnv } from "../lib/env";
import { log } from "../lib/logger";
import { getR2Client } from "../lib/r2";
import { startErrorReporting } from "../lib/sentry";
import { getSqsClient } from "../lib/sqs";
import { dispatchScanEmail } from "../modules/notifications/service";
import { loadArtifact } from "../modules/submissions/scan-artifact";
import { createScanConsumer } from "../modules/submissions/scan-consumer";
import { createScanProcessor } from "../modules/submissions/scan-service";
import {
  inspectPdf,
  inspectPresentation,
  scanForMalware,
} from "../modules/submissions/scan-tools";

const env = loadRuntimeEnv();
const socketPath = z
  .string()
  .startsWith("/")
  .max(103)
  .parse(process.env.CLAMD_SOCKET_PATH ?? "/run/clamav/clamd.ctl");
const database = openDatabase(env);
const storage = getR2Client(env);
const queue = getSqsClient(env);
startErrorReporting(env.SENTRY_DSN);
const endpoint = env.OTEL_EXPORTER_OTLP_ENDPOINT;
let telemetry: NodeSDK | undefined;
if (endpoint) {
  const url = new URL(endpoint);
  url.pathname = `${url.pathname.replace(/\/$/, "")}/v1/traces`;
  telemetry = new NodeSDK({
    autoDetectResources: false,
    logRecordProcessors: [],
    serviceName: `${env.OTEL_SERVICE_NAME}-upload-worker`,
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
  drain = setTimeout(() => active.abort(), 8000).unref();
  deadline = setTimeout(() => {
    log("error", "scanner.shutdown_timeout");
    process.exit(1);
  }, 12_000).unref();
  stop.abort();
}

process.once("SIGINT", stopWorker);
process.once("SIGTERM", stopWorker);

const processJob = createScanProcessor({
  database,
  load: (file, signal) =>
    loadArtifact(
      storage,
      env.R2_BUCKET_NAME,
      file,
      env.MAX_UPLOAD_SIZE_BYTES,
      signal,
    ),
  malware: (bytes, signal) => scanForMalware(bytes, socketPath, signal),
  pdf: inspectPdf,
  presentation: inspectPresentation,
});
const consume = createScanConsumer(
  queue,
  env.SQS_FILE_SCAN_QUEUE_URL,
  processJob,
);

async function pause() {
  await delay(2000, undefined, { signal: stop.signal }).catch(
    (error: unknown) => {
      if (!stop.signal.aborted) throw error;
    },
  );
}

async function scanLoop() {
  while (!stop.signal.aborted) {
    try {
      await consume(stop.signal, active.signal);
    } catch {
      if (!stop.signal.aborted) {
        log("error", "scanner.poll_failed");
        await pause();
      }
    }
  }
}

async function emailLoop() {
  while (!stop.signal.aborted) {
    const worked = await dispatchScanEmail(
      database,
      { client: queue, url: env.SQS_EMAIL_QUEUE_URL },
      stop.signal,
    ).catch(() => {
      if (!stop.signal.aborted)
        log("error", "scanner.email_dispatch_unavailable");
      return false;
    });
    if (!worked) await pause();
  }
}

try {
  await Promise.all([scanLoop(), emailLoop()]);
} finally {
  stopWorker();
  await Promise.allSettled([
    database.close(),
    telemetry?.shutdown(),
    closeSentry(1000),
  ]);
  clearTimeout(drain);
  clearTimeout(deadline);
  storage.destroy();
  queue.destroy();
}
