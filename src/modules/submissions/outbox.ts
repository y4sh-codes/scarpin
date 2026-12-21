import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { getDatabase } from "../../db";
import { fileScanOutbox, submissionFiles } from "../../db/schema";
import { loadRuntimeEnv } from "../../lib/env";
import { publishOutboxJob } from "../../lib/outbox-publisher";
import { getSqsClient } from "../../lib/sqs";
import { fileScanJob } from "./scan-job";

export function configureFileScanQueue(env = loadRuntimeEnv()) {
  return { client: getSqsClient(env), queueUrl: env.SQS_FILE_SCAN_QUEUE_URL };
}

type DispatchOptions = {
  database?: ReturnType<typeof getDatabase>;
  queue?: ReturnType<typeof configureFileScanQueue>;
  signal?: AbortSignal;
};

export async function dispatchFileScan(
  fileId?: string,
  {
    database = getDatabase(),
    queue = configureFileScanQueue(),
    signal,
  }: DispatchOptions = {},
) {
  return publishOutboxJob({
    database,
    client: queue.client,
    queueUrl: queue.queueUrl,
    parent: signal,
    event: "submissions.scan_dispatch",
    onInvalid: "retry",
    async claim(tx) {
      const [row] = await tx
        .select({
          submissionId: submissionFiles.submissionId,
          fileId: fileScanOutbox.fileId,
          correlationId: fileScanOutbox.correlationId,
          traceparent: fileScanOutbox.traceparent,
        })
        .from(fileScanOutbox)
        .innerJoin(
          submissionFiles,
          eq(submissionFiles.id, fileScanOutbox.fileId),
        )
        .where(
          and(
            isNull(fileScanOutbox.publishedAt),
            isNull(fileScanOutbox.failedAt),
            sql`${fileScanOutbox.nextAttemptAt} <= now()`,
            fileId ? eq(fileScanOutbox.fileId, fileId) : undefined,
          ),
        )
        .orderBy(asc(fileScanOutbox.nextAttemptAt), asc(fileScanOutbox.fileId))
        .limit(1)
        .for("update", { skipLocked: true, of: fileScanOutbox });
      return row;
    },
    parse(row) {
      const correlationId = fileScanJob.shape.correlationId.safeParse(
        row.correlationId,
      );
      const traceparent = fileScanJob.shape.traceparent.safeParse(
        row.traceparent ?? undefined,
      );
      // Queue identity comes from PostgreSQL relationships. Bad telemetry must not block the scan.
      const job = fileScanJob.safeParse({
        ...row,
        version: 1,
        type: "file-scan",
        jobId: row.fileId,
        correlationId: correlationId.success ? correlationId.data : row.fileId,
        traceparent: traceparent.success ? traceparent.data : undefined,
      });
      return job.success ? job.data : undefined;
    },
    save: async (tx, id, state) =>
      tx.update(fileScanOutbox).set(state).where(eq(fileScanOutbox.fileId, id)),
  });
}
