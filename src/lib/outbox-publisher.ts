import { SendMessageCommand, type SQSClient } from "@aws-sdk/client-sqs";
import { sql } from "drizzle-orm";
import { z } from "zod";
import type { openDatabase } from "../db";
import { log } from "./logger";

type Database = ReturnType<typeof openDatabase>;
type Transaction = Parameters<Parameters<Database["db"]["transaction"]>[0]>[0];

export async function publishOutboxJob<
  Row extends ({ fileId: string } | { deliveryKey: string }) & {
    correlationId?: string;
  },
>({
  database,
  client,
  queueUrl,
  parent,
  event,
  onInvalid = "archive",
  claim,
  parse,
  save,
}: {
  database: Database;
  client: SQSClient;
  queueUrl: string;
  parent?: AbortSignal;
  event: string;
  onInvalid?: "archive" | "retry";
  claim: (tx: Transaction) => Promise<Row | undefined>;
  parse: (row: Row) => object | undefined;
  save: (
    tx: Transaction,
    id: string,
    state: {
      publishedAt?: ReturnType<typeof sql>;
      nextAttemptAt?: ReturnType<typeof sql>;
      failedAt?: ReturnType<typeof sql>;
      failureCode?: string;
    },
  ) => Promise<unknown>;
}) {
  const timeout = AbortSignal.timeout(8000);
  const signal = parent ? AbortSignal.any([parent, timeout]) : timeout;
  return database.transactionWithSignal(signal, async (tx) => {
    await tx.execute(sql`set local statement_timeout = '6s'`);
    const row = await claim(tx);
    if (!row) return false;
    signal.throwIfAborted();
    const correlationId = z.uuid().safeParse(row.correlationId);
    const field = "fileId" in row ? "fileId" : "deliveryKey";
    const id = "fileId" in row ? row.fileId : row.deliveryKey;
    const fields = {
      [field]: id,
      ...(correlationId.success && { correlationId: correlationId.data }),
    };
    const nextAttemptAt = sql`clock_timestamp() + interval '30 seconds'`;

    const job = parse(row);
    if (!job) {
      await save(
        tx,
        id,
        onInvalid === "retry"
          ? { nextAttemptAt }
          : {
              failedAt: sql`clock_timestamp()`,
              failureCode: "INVALID_PAYLOAD",
            },
      );
      log("error", `${event}_invalid_payload`, fields);
      return true;
    }

    // The row stays locked during the bounded send. An ambiguous send is retried with the same job ID.
    let sent = false;
    try {
      const response = await client.send(
        new SendMessageCommand({
          QueueUrl: queueUrl,
          MessageBody: JSON.stringify(job),
        }),
        { abortSignal: AbortSignal.any([signal, AbortSignal.timeout(4000)]) },
      );
      z.object({ MessageId: z.string().min(1) }).parse(response);
      sent = true;
    } catch {
      signal.throwIfAborted();
      log("error", `${event}_retry`, fields);
    }
    signal.throwIfAborted();
    await save(
      tx,
      id,
      sent ? { publishedAt: sql`clock_timestamp()` } : { nextAttemptAt },
    );
    return true;
  });
}
