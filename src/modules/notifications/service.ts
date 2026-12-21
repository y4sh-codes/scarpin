import { SendMessageCommand, type SQSClient } from "@aws-sdk/client-sqs";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import type { openDatabase } from "../../db";
import { scanEmailOutbox } from "../../db/schema";
import { log } from "../../lib/logger";
import { scanEmailJob } from "./schema";

export function dispatchScanEmail(
  database: ReturnType<typeof openDatabase>,
  queue: { client: SQSClient; url: string },
  parent: AbortSignal,
) {
  const signal = AbortSignal.any([parent, AbortSignal.timeout(8000)]);
  return database.transactionWithSignal(signal, async (tx) => {
    await tx.execute(sql`set local statement_timeout = '6s'`);
    const [entry] = await tx
      .select()
      .from(scanEmailOutbox)
      .where(
        and(
          isNull(scanEmailOutbox.publishedAt),
          sql`${scanEmailOutbox.nextAttemptAt} <= now()`,
        ),
      )
      .orderBy(asc(scanEmailOutbox.nextAttemptAt), asc(scanEmailOutbox.fileId))
      .limit(1)
      .for("update", { skipLocked: true });
    if (!entry) return false;

    let sent = false;
    try {
      signal.throwIfAborted();
      const job = scanEmailJob.parse(entry.payload);
      if (job.fileId !== entry.fileId)
        throw new Error("Scan email job identity mismatch.");
      const response = await queue.client.send(
        new SendMessageCommand({
          QueueUrl: queue.url,
          MessageBody: JSON.stringify(job),
        }),
        { abortSignal: AbortSignal.any([signal, AbortSignal.timeout(4000)]) },
      );
      z.object({ MessageId: z.string().min(1) }).parse(response);
      sent = true;
    } catch {
      signal.throwIfAborted();
      log("error", "scanner.email_dispatch_retry", { fileId: entry.fileId });
    }

    await tx
      .update(scanEmailOutbox)
      .set(
        sent
          ? { publishedAt: sql`clock_timestamp()` }
          : { nextAttemptAt: sql`clock_timestamp() + interval '30 seconds'` },
      )
      .where(eq(scanEmailOutbox.fileId, entry.fileId));
    return true;
  });
}
