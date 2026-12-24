import type { SQSClient } from "@aws-sdk/client-sqs";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import type { openDatabase } from "../../db";
import { notificationOutbox, scanEmailOutbox } from "../../db/schema";
import { publishOutboxJob } from "../../lib/outbox-publisher";
import { emailJob, scanEmailJob } from "./schema";

export function dispatchScanEmail(
  database: ReturnType<typeof openDatabase>,
  queue: { client: SQSClient; url: string },
  parent: AbortSignal,
) {
  return publishOutboxJob({
    database,
    client: queue.client,
    queueUrl: queue.url,
    parent,
    event: "scanner.email_dispatch",
    async claim(tx) {
      const [entry] = await tx
        .select()
        .from(scanEmailOutbox)
        .where(
          and(
            isNull(scanEmailOutbox.publishedAt),
            isNull(scanEmailOutbox.failedAt),
            sql`${scanEmailOutbox.nextAttemptAt} <= now()`,
          ),
        )
        .orderBy(
          asc(scanEmailOutbox.nextAttemptAt),
          asc(scanEmailOutbox.fileId),
        )
        .limit(1)
        .for("update", { skipLocked: true });
      return entry;
    },
    parse(entry) {
      const job = scanEmailJob.safeParse(entry.payload);
      return job.success && job.data.fileId === entry.fileId
        ? job.data
        : undefined;
    },
    save: async (tx, id, state) =>
      tx
        .update(scanEmailOutbox)
        .set(state)
        .where(eq(scanEmailOutbox.fileId, id)),
  });
}

export function dispatchNotification(
  database: ReturnType<typeof openDatabase>,
  queue: { client: SQSClient; url: string },
  parent: AbortSignal,
) {
  return publishOutboxJob({
    database,
    client: queue.client,
    queueUrl: queue.url,
    parent,
    event: "email.outbox",
    async claim(tx) {
      const [entry] = await tx
        .select()
        .from(notificationOutbox)
        .where(
          and(
            isNull(notificationOutbox.publishedAt),
            isNull(notificationOutbox.failedAt),
            sql`${notificationOutbox.nextAttemptAt} <= now()`,
          ),
        )
        .orderBy(
          asc(notificationOutbox.nextAttemptAt),
          asc(notificationOutbox.deliveryKey),
        )
        .limit(1)
        .for("update", { skipLocked: true });
      return entry;
    },
    parse(entry) {
      const job = emailJob.safeParse(entry.payload);
      return job.success &&
        job.data.deliveryKey === entry.deliveryKey &&
        job.data.correlationId === entry.correlationId
        ? job.data
        : undefined;
    },
    save: (tx, id, state) =>
      tx
        .update(notificationOutbox)
        .set(state)
        .where(eq(notificationOutbox.deliveryKey, id)),
  });
}
