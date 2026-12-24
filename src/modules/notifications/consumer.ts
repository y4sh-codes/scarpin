import {
  ChangeMessageVisibilityCommand,
  DeleteMessageCommand,
  GetQueueAttributesCommand,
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
import { DatabaseError } from "pg";
import { z } from "zod";
import { log } from "../../lib/logger";
import { reportException } from "../../lib/sentry";
import { type EmailOutcome, EmailProcessingError } from "./delivery";
import { type EmailJob, emailJob } from "./schema";

const messageBody = z.string().min(1).max(4096);
const receiptHandle = z.string().min(1);
const receiveCount = z
  .string()
  .regex(/^[1-9]\d{0,5}$/)
  .transform(Number);
const redrivePolicy = z.object({
  deadLetterTargetArn: z.string().regex(/^arn:[^:]+:sqs:/),
  maxReceiveCount: z.union([receiveCount, z.int().min(1)]),
});

export async function verifyEmailRedrive(client: SQSClient, queueUrl: string) {
  const response = await client.send(
    new GetQueueAttributesCommand({
      QueueUrl: queueUrl,
      AttributeNames: ["RedrivePolicy"],
    }),
    { abortSignal: AbortSignal.timeout(4000) },
  );
  let policy: unknown;
  try {
    policy = JSON.parse(response.Attributes?.RedrivePolicy ?? "");
  } catch {}
  if (!redrivePolicy.safeParse(policy).success)
    throw new Error("The email queue requires a dead-letter redrive policy.");
}

export function createEmailConsumer(
  client: SQSClient,
  queueUrl: string,
  processJob: (job: EmailJob, signal: AbortSignal) => Promise<EmailOutcome>,
) {
  return async (pollSignal: AbortSignal, workSignal: AbortSignal) => {
    const response = await client.send(
      new ReceiveMessageCommand({
        QueueUrl: queueUrl,
        MaxNumberOfMessages: 1,
        WaitTimeSeconds: 20,
        VisibilityTimeout: 45,
        MessageSystemAttributeNames: ["ApproximateReceiveCount"],
      }),
      {
        abortSignal: AbortSignal.any([pollSignal, AbortSignal.timeout(25_000)]),
      },
    );
    const message = response.Messages?.[0];
    if (pollSignal.aborted || !message) return;

    const receipt = receiptHandle.safeParse(message.ReceiptHandle);
    if (!receipt.success) {
      log("error", "email.invalid_receipt");
      return;
    }
    const signal = AbortSignal.any([workSignal, AbortSignal.timeout(25_000)]);
    const postpone = (seconds: number) =>
      client.send(
        new ChangeMessageVisibilityCommand({
          QueueUrl: queueUrl,
          ReceiptHandle: receipt.data,
          VisibilityTimeout: seconds,
        }),
        { abortSignal: AbortSignal.any([signal, AbortSignal.timeout(4000)]) },
      );

    let payload: unknown;
    try {
      payload = JSON.parse(messageBody.parse(message.Body));
    } catch {}
    const parsed = emailJob.safeParse(payload);
    if (!parsed.success) {
      log("error", "email.invalid_message");
      await postpone(5);
      return;
    }

    const job = parsed.data;
    const attempt = receiveCount.safeParse(
      message.Attributes?.ApproximateReceiveCount,
    );
    const count = attempt.success ? attempt.data : 1;
    const parent = propagation.extract(ROOT_CONTEXT, {
      traceparent: job.traceparent,
    });
    await trace.getTracer("innofusion.email").startActiveSpan(
      "email process",
      {
        kind: SpanKind.CONSUMER,
        attributes: { "messaging.system": "aws_sqs" },
      },
      parent,
      async (span) => {
        const started = performance.now();
        const fields = {
          correlationId: job.correlationId,
          template: job.template,
          attempt: count,
        };

        try {
          let outcome: EmailOutcome;
          try {
            outcome = await processJob(job, signal);
          } catch (error) {
            signal.throwIfAborted();
            const cause =
              error instanceof EmailProcessingError ? error.cause : error;
            const databaseError =
              cause instanceof DatabaseError
                ? cause
                : cause instanceof Error && cause.cause instanceof DatabaseError
                  ? cause.cause
                  : undefined;
            const databaseCode = databaseError?.code;
            log("error", "email.processing_error", {
              ...fields,
              operation:
                error instanceof EmailProcessingError
                  ? error.operation
                  : "process_job",
              ...(databaseCode &&
                /^[0-9A-Z]{5}$/.test(databaseCode) && { databaseCode }),
            });
            outcome = { kind: "retry" };
          }
          signal.throwIfAborted();
          if (outcome.kind === "sent" || outcome.kind === "duplicate") {
            await client.send(
              new DeleteMessageCommand({
                QueueUrl: queueUrl,
                ReceiptHandle: receipt.data,
              }),
              {
                abortSignal: AbortSignal.any([
                  signal,
                  AbortSignal.timeout(4000),
                ]),
              },
            );
          } else {
            span.setStatus({ code: SpanStatusCode.ERROR });
            if (outcome.kind === "retry") {
              if (outcome.providerStatus !== undefined) {
                log("error", "email.provider_retry", {
                  ...fields,
                  status: outcome.providerStatus,
                });
              }
              const backoff = Math.min(900, 15 * 2 ** Math.min(count - 1, 6));
              await postpone(
                Math.min(43_200, Math.max(backoff, outcome.retryAfter ?? 0)),
              );
              reportException(
                new Error("Email delivery will be retried."),
                job.correlationId,
              );
            } else {
              await postpone(5);
              log("error", "email.unprocessable", {
                ...fields,
                reason: outcome.reason,
              });
            }
          }
          span.setAttribute("email.outcome", outcome.kind);
          log("info", "email.handled", {
            ...fields,
            outcome: outcome.kind,
            durationMs: Math.round(performance.now() - started),
          });
        } catch {
          span.setStatus({ code: SpanStatusCode.ERROR });
          if (!workSignal.aborted) {
            log("error", "email.attempt_failed", fields);
            reportException(
              new Error("Email attempt did not finish."),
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
