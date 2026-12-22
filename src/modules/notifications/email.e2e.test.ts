import { expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import {
  CreateQueueCommand,
  DeleteQueueCommand,
  GetQueueAttributesCommand,
  ReceiveMessageCommand,
  SendMessageCommand,
} from "@aws-sdk/client-sqs";
import { eq, inArray } from "drizzle-orm";
import { openDatabase } from "../../db";
import {
  domains,
  emailDeliveries,
  evaluatorAssignments,
  notificationOutbox,
  problemStatements,
  submissions,
  teamMembers,
  teams,
  users,
} from "../../db/schema";
import { loadEmailWorkerEnv } from "../../lib/env";
import { closeRedisConnection } from "../../lib/redis";
import { getSqsClient } from "../../lib/sqs";
import { createApp } from "../../server/app";
import { acceptTeamInvite, createTeam } from "../teams/service";
import { createEmailConsumer, verifyEmailRedrive } from "./consumer";
import { createEmailProcessor } from "./delivery";
import { createResendSender } from "./provider";
import { emailJob } from "./schema";
import { dispatchNotification } from "./service";

test.if(process.env.SCARPIN_EMAIL_TEST_SERVICES === "1")(
  "sign-up and membership outboxes publish durable jobs, retries deduplicate, and poison jobs redrive",
  async () => {
    const env = loadEmailWorkerEnv();
    const email = (label: string) =>
      `email-${label}-${randomUUID()}@example.com`;
    const emails = [email("leader"), email("teammate"), email("evaluator")];
    const database = openDatabase(env);
    const { db } = database;
    const queue = getSqsClient(env);
    const token = randomUUID();
    const signal = AbortSignal.timeout(90_000);
    const queueUrls: string[] = [];
    const userIds: string[] = [];
    const keys: string[] = [];
    let teamId: string | undefined;
    let domainId: string | undefined;
    let submissionId: string | undefined;
    let assignmentId: string | undefined;
    let problemId: string | undefined;

    async function createQueue(
      label: string,
      attributes?: Record<string, string>,
    ) {
      const { QueueUrl } = await queue.send(
        new CreateQueueCommand({
          QueueName: `email-test-${label}-${token}`,
          Attributes: attributes,
        }),
      );
      if (!QueueUrl) throw new Error("Expected test queue URL.");
      queueUrls.unshift(QueueUrl);
      return QueueUrl;
    }

    try {
      const deadLetter = await createQueue("failed");
      const { Attributes } = await queue.send(
        new GetQueueAttributesCommand({
          QueueUrl: deadLetter,
          AttributeNames: ["QueueArn"],
        }),
      );
      const url = await createQueue("main", {
        RedrivePolicy: JSON.stringify({
          deadLetterTargetArn: Attributes?.QueueArn,
          maxReceiveCount: 2,
        }),
      });
      await verifyEmailRedrive(queue, url);

      const app = createApp();
      async function register(email: string) {
        const origin = new URL(env.APP_URL).origin;
        const response = await app.request(`${origin}/api/auth/sign-up`, {
          method: "POST",
          headers: { Origin: origin, "Content-Type": "application/json" },
          body: JSON.stringify({
            fullName: "Email Test",
            email,
            password: randomUUID(),
          }),
        });
        expect(response.status).toBe(201);
        const data = (await response.json()) as { user: { id: string } };
        userIds.push(data.user.id);
        keys.push(`registration-confirmation:${data.user.id}`);
        return data.user.id;
      }

      const leader = await register(emails[0]);
      const [registration] = await db
        .select()
        .from(notificationOutbox)
        .where(eq(notificationOutbox.deliveryKey, keys[0]));
      expect(registration.publishedAt).toBeNull();
      const registrationJob = emailJob.parse(registration.payload);
      expect(registrationJob.recipientUserId).toBe(leader);

      const accepted = new Map<string, string>();
      let providerCalls = 0;
      const fakeRequest = createResendSender("test-key", async (_url, init) => {
        const key = new Headers(init.headers).get("Idempotency-Key");
        if (!key) throw new Error("Expected a stable delivery key.");
        providerCalls++;
        const previous = accepted.get(key);
        if (previous) return Response.json({ id: previous });
        const id = randomUUID();
        accepted.set(key, id);
        if (key === registrationJob.deliveryKey)
          throw new Error("simulated lost acceptance response");
        return Response.json({ id });
      });
      const makeProcessor = () =>
        createEmailProcessor({
          database,
          redisUrl: env.REDIS_URL,
          appOrigin: env.APP_URL,
          from: env.NOTIFICATION_FROM_EMAIL,
          send: fakeRequest,
        });
      expect((await makeProcessor()(registrationJob, signal)).kind).toBe(
        "retry",
      );
      expect(
        await dispatchNotification(database, { client: queue, url }, signal),
      ).toBe(true);
      const consume = createEmailConsumer(queue, url, makeProcessor());
      await consume(signal, signal);
      const [receipt] = await db
        .select()
        .from(emailDeliveries)
        .where(eq(emailDeliveries.deliveryKey, registrationJob.deliveryKey));
      expect(receipt.providerId).toBe(
        accepted.get(registrationJob.deliveryKey) ?? null,
      );
      expect(receipt.sentAt).toBeInstanceOf(Date);

      await queue.send(
        new SendMessageCommand({
          QueueUrl: url,
          MessageBody: JSON.stringify(registrationJob),
        }),
      );
      await consume(signal, signal);
      expect(providerCalls).toBe(2);
      expect(accepted.size).toBe(1);

      const [domain] = await db
        .insert(domains)
        .values({
          name: "Email test domain",
          slug: `email-${token}`,
          description: "Disposable email test",
          isPublished: true,
        })
        .returning({ id: domains.id });
      domainId = domain.id;
      const team = await createTeam(leader, {
        name: "Email test team",
        domain_id: domainId,
      });
      teamId = team.team_id;
      const member = await register(emails[1]);
      const correlationId = randomUUID();
      const teamKey = `team-joined:${teamId}:${member}`;
      keys.push(teamKey);
      expect(
        (
          await acceptTeamInvite(
            member,
            teamId,
            team.invite_code,
            correlationId,
          )
        ).created,
      ).toBe(true);
      expect(
        (
          await acceptTeamInvite(
            member,
            teamId,
            team.invite_code,
            correlationId,
          )
        ).created,
      ).toBe(false);
      const [membership] = await db
        .select()
        .from(notificationOutbox)
        .where(eq(notificationOutbox.deliveryKey, teamKey));
      expect(emailJob.parse(membership.payload).template).toBe("team-joined");
      expect(
        (await makeProcessor()(emailJob.parse(membership.payload), signal))
          .kind,
      ).toBe("sent");

      const [evaluator] = await db
        .insert(users)
        .values({
          email: emails[2],
          fullName: "Test Evaluator",
          globalRole: "EVALUATOR",
        })
        .returning({ id: users.id });
      userIds.push(evaluator.id);
      const [problem] = await db
        .insert(problemStatements)
        .values({
          domainId,
          title: "Test Problem",
          referenceCode: `EMAIL-${token}`,
          description: "Disposable email test",
          isPublished: true,
        })
        .returning({ id: problemStatements.id });
      problemId = problem.id;
      const [submission] = await db
        .insert(submissions)
        .values({
          teamId,
          problemStatementId: problemId,
          projectTitle: "Test project",
          abstract: "Test abstract",
          description: "Test description",
          status: "SUBMITTED",
        })
        .returning({ id: submissions.id });
      submissionId = submission.id;
      const [assignment] = await db
        .insert(evaluatorAssignments)
        .values({
          submissionId,
          evaluatorUserId: evaluator.id,
          assignedByUserId: leader,
        })
        .returning({ id: evaluatorAssignments.id });
      assignmentId = assignment.id;
      const assignmentKey = `evaluator-assignment:${assignmentId}:${evaluator.id}`;
      keys.push(assignmentKey);
      const assignmentJob = emailJob.parse({
        version: 1,
        template: "evaluator-assignment",
        assignmentId,
        deliveryKey: assignmentKey,
        recipientUserId: evaluator.id,
        correlationId,
      });
      expect((await makeProcessor()(assignmentJob, signal)).kind).toBe("sent");

      await queue.send(
        new SendMessageCommand({
          QueueUrl: url,
          MessageBody: "invalid-email-job",
        }),
      );
      await consume(signal, signal);
      await consume(signal, signal);
      // A receive after the second visibility period moves the exhausted message to the DLQ.
      await Bun.sleep(5100);
      await queue.send(
        new ReceiveMessageCommand({ QueueUrl: url, WaitTimeSeconds: 2 }),
      );
      const failed = await queue.send(
        new ReceiveMessageCommand({ QueueUrl: deadLetter, WaitTimeSeconds: 5 }),
      );
      expect(failed.Messages?.[0]?.Body).toBe("invalid-email-job");
    } finally {
      try {
        await db
          .delete(emailDeliveries)
          .where(inArray(emailDeliveries.deliveryKey, keys));
        await db
          .delete(notificationOutbox)
          .where(inArray(notificationOutbox.deliveryKey, keys));
        if (assignmentId)
          await db
            .delete(evaluatorAssignments)
            .where(eq(evaluatorAssignments.id, assignmentId));
        if (submissionId)
          await db.delete(submissions).where(eq(submissions.id, submissionId));
        if (problemId)
          await db
            .delete(problemStatements)
            .where(eq(problemStatements.id, problemId));
        if (teamId) {
          await db.delete(teamMembers).where(eq(teamMembers.teamId, teamId));
          await db.delete(teams).where(eq(teams.id, teamId));
        }
        if (domainId) await db.delete(domains).where(eq(domains.id, domainId));
        await db.delete(users).where(inArray(users.id, userIds));
      } finally {
        await Promise.allSettled(
          queueUrls.map((QueueUrl) =>
            queue.send(new DeleteQueueCommand({ QueueUrl })),
          ),
        );
        queue.destroy();
        closeRedisConnection();
        await database.close();
      }
    }
  },
  95_000,
);
