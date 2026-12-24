import { randomUUID } from "node:crypto";
import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { test as base } from "@playwright/test";
import { inArray } from "drizzle-orm";
import { openDatabase } from "../../src/db";
import {
  emailDeliveries,
  fileScanOutbox,
  notificationOutbox,
  scanEmailOutbox,
  submissionFiles,
  submissions,
  submissionUploads,
  teamMembers,
  teams,
  users,
} from "../../src/db/schema";
import { loadRuntimeEnv } from "../../src/lib/env";
import { getR2Client } from "../../src/lib/r2";

async function removeParticipants(emails: string[]) {
  const env = loadRuntimeEnv();
  const { db, close } = openDatabase();
  try {
    await db.transaction(async (tx) => {
      const testUsers = tx
        .select({ id: users.id })
        .from(users)
        .where(inArray(users.email, emails));
      const testTeams = tx
        .select({ id: teams.id })
        .from(teams)
        .where(inArray(teams.leaderUserId, testUsers));
      const testSubmissions = tx
        .select({ id: submissions.id })
        .from(submissions)
        .where(inArray(submissions.teamId, testTeams));
      const uploadedFiles = await tx
        .select({
          id: submissionFiles.id,
          objectKey: submissionFiles.objectKey,
        })
        .from(submissionFiles)
        .where(inArray(submissionFiles.submissionId, testSubmissions))
        .for("update");
      const intents = await tx
        .select({ objectKey: submissionUploads.objectKey })
        .from(submissionUploads)
        .where(inArray(submissionUploads.teamId, testTeams));
      const keys = new Set(
        [...intents, ...uploadedFiles].map((row) => row.objectKey),
      );

      for (const Key of keys) {
        await getR2Client(env).send(
          new DeleteObjectCommand({ Bucket: env.R2_BUCKET_NAME, Key }),
          { abortSignal: AbortSignal.timeout(5_000) },
        );
      }

      const fileIds = uploadedFiles.map((row) => row.id);
      const accounts = await testUsers;
      const ownedTeams = await testTeams;
      const scanEmails = await tx
        .select({ payload: scanEmailOutbox.payload })
        .from(scanEmailOutbox)
        .where(inArray(scanEmailOutbox.fileId, fileIds));
      const emailKeys = [
        ...accounts.map(({ id }) => `registration-confirmation:${id}`),
        ...ownedTeams.flatMap(({ id: teamId }) =>
          accounts.map(({ id }) => `team-joined:${teamId}:${id}`),
        ),
        ...scanEmails.map(({ payload }) => payload.deliveryKey),
      ];
      await tx
        .delete(emailDeliveries)
        .where(inArray(emailDeliveries.deliveryKey, emailKeys));
      await tx
        .delete(notificationOutbox)
        .where(inArray(notificationOutbox.deliveryKey, emailKeys));
      await tx
        .delete(scanEmailOutbox)
        .where(inArray(scanEmailOutbox.fileId, fileIds));
      await tx
        .delete(fileScanOutbox)
        .where(inArray(fileScanOutbox.fileId, fileIds));
      await tx
        .delete(submissionFiles)
        .where(inArray(submissionFiles.id, fileIds));
      await tx
        .delete(submissions)
        .where(inArray(submissions.teamId, testTeams));
      await tx
        .delete(submissionUploads)
        .where(inArray(submissionUploads.teamId, testTeams));
      await tx
        .delete(teamMembers)
        .where(inArray(teamMembers.userId, testUsers));
      await tx.delete(teams).where(inArray(teams.leaderUserId, testUsers));
      // Auth accounts and sessions cascade with their user.
      await tx.delete(users).where(inArray(users.email, emails));
    });
  } finally {
    await close();
  }
}

export const test = base.extend<{
  participantEmails: { leader: string; teammate: string };
}>({
  participantEmails: async ({ page }, use) => {
    const emails = {
      leader: `portal-${randomUUID()}@example.com`,
      teammate: `portal-${randomUUID()}@example.com`,
    };
    try {
      await use(emails);
    } finally {
      await page
        .close()
        .finally(() => removeParticipants(Object.values(emails)));
    }
  },
});
