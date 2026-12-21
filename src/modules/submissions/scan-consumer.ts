import { setTimeout as delay } from "node:timers/promises";
import {
  ChangeMessageVisibilityCommand,
  DeleteMessageCommand,
  ReceiveMessageCommand,
  type SQSClient,
} from "@aws-sdk/client-sqs";
import {
  propagation,
  ROOT_CONTEXT,
  SpanKind,
  SpanStatusCode,
  trace,
} from "@opentelemetry/api";
import { z } from "zod";
import { log } from "../../lib/logger";
import { reportException } from "../../lib/sentry";
import { fileScanJob } from "./scan-job";
import type { createScanProcessor } from "./scan-service";

const receivedMessage = z.object({
  ReceiptHandle: z.string().min(1),
  Body: z.string().min(1).max(4096),
});

const visibilityTimeout = 60;

export function createScanConsumer(
  client: SQSClient,
  queueUrl: string,
  processJob: ReturnType<typeof createScanProcessor>,
  heartbeatMs = 20_000,
) {
  return async (pollSignal: AbortSignal, workSignal: AbortSignal) => {
    const response = await client.send(
      new ReceiveMessageCommand({
        QueueUrl: queueUrl,
        MaxNumberOfMessages: 1,
        VisibilityTimeout: visibilityTimeout,
        WaitTimeSeconds: 20,
      }),
      {
        abortSignal: AbortSignal.any([pollSignal, AbortSignal.timeout(25_000)]),
      },
    );

    if (pollSignal.aborted || !response.Messages?.length) return;
    const message = receivedMessage.safeParse(response.Messages[0]);
    if (!message.success) {
      log("error", "scanner.invalid_message");
      return;
    }

    let payload: unknown;
    try {
      payload = JSON.parse(message.data.Body);
    } catch {
      log("error", "scanner.invalid_message");
      return;
    }
    const parsed = fileScanJob.safeParse(payload);
    if (!parsed.success) {
      log("error", "scanner.invalid_message");
      return;
    }

    const job = parsed.data;
    const receipt = message.data.ReceiptHandle;
    const lease = new AbortController();
    const heartbeatStop = new AbortController();
    const scanSignal = AbortSignal.any([
      workSignal,
      lease.signal,
      AbortSignal.timeout(55_000),
    ]);
    const renewalSignal = AbortSignal.any([scanSignal, heartbeatStop.signal]);
    const started = performance.now();
    const parent = propagation.extract(ROOT_CONTEXT, {
      traceparent: job.traceparent,
    });
    await trace.getTracer("innofusion.scanner").startActiveSpan(
      "file-scan process",
      {
        kind: SpanKind.CONSUMER,
        attributes: { "messaging.system": "aws_sqs" },
      },
      parent,
      async (span) => {
        const heartbeat = (async () => {
          try {
            while (!renewalSignal.aborted) {
              await delay(heartbeatMs, undefined, { signal: renewalSignal });
              await client.send(
                new ChangeMessageVisibilityCommand({
                  QueueUrl: queueUrl,
                  ReceiptHandle: receipt,
                  VisibilityTimeout: visibilityTimeout,
                }),
                {
                  abortSignal: AbortSignal.any([
                    renewalSignal,
                    AbortSignal.timeout(4000),
                  ]),
                },
              );
            }
          } catch {
            if (!renewalSignal.aborted) lease.abort();
          }
        })();

        try {
          let outcome: Awaited<ReturnType<typeof processJob>>;
          try {
            outcome = await processJob(job, scanSignal);
          } finally {
            heartbeatStop.abort();
            await heartbeat;
          }
          scanSignal.throwIfAborted();
          await client.send(
            new DeleteMessageCommand({
              QueueUrl: queueUrl,
              ReceiptHandle: receipt,
            }),
            {
              abortSignal: AbortSignal.any([
                scanSignal,
                AbortSignal.timeout(4000),
              ]),
            },
          );
          span.setAttribute("scanner.outcome", outcome);
          log("info", "scanner.handled", {
            outcome,
            correlationId: job.correlationId,
            durationMs: Math.round(performance.now() - started),
          });
        } catch {
          span.setStatus({ code: SpanStatusCode.ERROR });
          if (!workSignal.aborted) {
            log("error", "scanner.retry", {
              correlationId: job.correlationId,
              durationMs: Math.round(performance.now() - started),
            });
            reportException(
              new Error("File scan attempt did not complete."),
              job.correlationId,
            );
          }
        } finally {
          span.end();
        }
      },
    );
  };
}
