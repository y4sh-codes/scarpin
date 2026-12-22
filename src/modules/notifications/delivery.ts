import { createHash, randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import type { openDatabase } from "../../db";
import { emailDeliveries } from "../../db/schema";
import { log } from "../../lib/logger";
import { runRedisCommand } from "../../lib/redis";
import type { createResendSender } from "./provider";
import { resolveRecipient } from "./recipient";
import type { EmailJob } from "./schema";
import { renderEmail } from "./templates";

const releaseLease = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0
`;

export type EmailOutcome =
  | { kind: "sent" }
  | { kind: "duplicate" }
  | { kind: "retry"; retryAfter?: number; providerStatus?: number }
  | { kind: "terminal"; reason: string };

export class EmailProcessingError extends Error {
  constructor(
    readonly operation: string,
    cause: unknown,
  ) {
    super("Email processing failed.", { cause });
  }
}

export function createEmailProcessor({
  database,
  redisUrl,
  appOrigin,
  from,
  send,
}: {
  database: ReturnType<typeof openDatabase>;
  redisUrl: string;
  appOrigin: string;
  from: string;
  send: ReturnType<typeof createResendSender>;
}) {
  const { db } = database;
  return async (job: EmailJob, signal: AbortSignal): Promise<EmailOutcome> => {
    const key = `notification:v1:lease:${job.deliveryKey}`;
    const existing = eq(emailDeliveries.deliveryKey, job.deliveryKey);
    const token = randomUUID();
    let operation = "redis_claim";
    let claimed = false;
    try {
      claimed = Boolean(
        await runRedisCommand(
          (client) => client.set(key, token, { NX: true, EX: 45 }),
          redisUrl,
        ),
      );
      if (!claimed) return { kind: "retry" };
      operation = "read_delivery";
      const [delivery] = await db
        .select({
          sentAt: emailDeliveries.sentAt,
          failureCode: emailDeliveries.failureCode,
          fingerprint: emailDeliveries.requestFingerprint,
          retryableAge: sql<boolean>`${emailDeliveries.firstAttemptAt} > now() - interval '23 hours'`,
        })
        .from(emailDeliveries)
        .where(existing);
      if (delivery?.sentAt) return { kind: "duplicate" };
      if (delivery?.failureCode)
        return { kind: "terminal", reason: delivery.failureCode };
      if (delivery && !delivery.retryableAge)
        return { kind: "terminal", reason: "IDEMPOTENCY_WINDOW_EXPIRED" };

      operation = "resolve_recipient";
      const recipient = await resolveRecipient(db, job);
      if (!recipient)
        return { kind: "terminal", reason: "RECIPIENT_OR_EVENT_UNAVAILABLE" };
      const body = {
        from,
        to: recipient.email,
        ...renderEmail(job, appOrigin, recipient),
      };
      const requestFingerprint = createHash("sha256")
        .update(JSON.stringify(body))
        .digest("hex");
      if (delivery) {
        if (delivery.fingerprint !== requestFingerprint)
          return { kind: "terminal", reason: "EMAIL_CONTENT_CHANGED" };
      } else {
        operation = "record_attempt";
        const inserted = await db
          .insert(emailDeliveries)
          .values({ deliveryKey: job.deliveryKey, requestFingerprint })
          .onConflictDoNothing()
          .returning({ key: emailDeliveries.deliveryKey });
        if (inserted.length === 0) return { kind: "retry" };
      }

      signal.throwIfAborted();
      operation = "send_email";
      const outcome = await send(body, job.deliveryKey, signal);
      operation = "record_outcome";
      if (outcome.kind === "sent") {
        await db
          .update(emailDeliveries)
          .set({ sentAt: sql`clock_timestamp()`, providerId: outcome.id })
          .where(existing);
        return { kind: "sent" };
      }
      if (outcome.kind === "terminal") {
        await db
          .update(emailDeliveries)
          .set({ failureCode: outcome.reason })
          .where(existing);
      }
      return outcome;
    } catch (cause) {
      throw new EmailProcessingError(operation, cause);
    } finally {
      if (claimed)
        await runRedisCommand(
          (client) =>
            client.eval(releaseLease, { keys: [key], arguments: [token] }),
          redisUrl,
        ).catch(() =>
          log("error", "email.lease_release_failed", {
            correlationId: job.correlationId,
          }),
        );
    }
  };
}
