import { expect, test } from "bun:test";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { DeleteObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import {
  CreateQueueCommand,
  DeleteQueueCommand,
  ReceiveMessageCommand,
  SendMessageCommand,
} from "@aws-sdk/client-sqs";
import { eq, inArray } from "drizzle-orm";
import { openDatabase } from "../../db";
import {
  domains,
  problemStatements,
  scanEmailOutbox,
  submissionFiles,
  submissions,
  submissionUploads,
  teams,
  users,
} from "../../db/schema";
import { loadRuntimeEnv } from "../../lib/env";
import { getR2Client } from "../../lib/r2";
import { getSqsClient } from "../../lib/sqs";
import { scanEmailJob } from "../notifications/schema";
import { dispatchScanEmail } from "../notifications/service";
import { loadArtifact } from "./scan-artifact";
import { createScanConsumer } from "./scan-consumer";
import { fileScanJob } from "./scan-job";
import { createScanProcessor } from "./scan-service";
import { inspectPdf, inspectPresentation, scanForMalware } from "./scan-tools";

const cleanPdf = readFileSync(new URL("./fixtures/clean.pdf", import.meta.url));

test.skipIf(process.env.SCARPIN_SCANNER_TEST_SERVICES !== "1")(
  "real scanner, storage, database and queues persist verdicts and recover email handoff",
  async () => {
    const env = loadRuntimeEnv();
    const database = openDatabase(env);
    const storage = getR2Client(env);
    const sqs = getSqsClient(env);
    const { db } = database;
    const signal = AbortSignal.timeout(40_000);
    const recipient = randomUUID();
    const domainId = randomUUID();
    const problemId = randomUUID();
    const teamIds: string[] = [];
    const fileIds: string[] = [];
    const objectKeys: string[] = [];
    const queueUrls: string[] = [];
    const socket = process.env.CLAMD_SOCKET_PATH ?? "/run/clamav/clamd.ctl";

    async function createQueue() {
      const response = await sqs.send(
        new CreateQueueCommand({ QueueName: `scanner-${randomUUID()}` }),
      );
      if (!response.QueueUrl)
        throw new Error("Test queue creation returned no URL.");
      queueUrls.push(response.QueueUrl);
      return response.QueueUrl;
    }

    async function fixture(bytes: Buffer) {
      const teamId = randomUUID();
      const submissionId = randomUUID();
      const fileId = randomUUID();
      const objectKey = `submissions/${teamId}/${randomUUID()}`;
      teamIds.push(teamId);
      fileIds.push(fileId);
      objectKeys.push(objectKey);
      const uploaded = await storage.send(
        new PutObjectCommand({
          Bucket: env.R2_BUCKET_NAME,
          Key: objectKey,
          Body: bytes,
          ContentType: "application/pdf",
          ContentLength: bytes.length,
        }),
      );
      if (!uploaded.ETag) throw new Error("Test upload returned no ETag.");
      const checksum = createHash("sha256").update(bytes).digest("hex");

      await db.transaction(async (tx) => {
        await tx.insert(teams).values({
          id: teamId,
          name: "Scan fixture",
          inviteCode: teamId,
          leaderUserId: recipient,
          domainId,
        });
        await tx.insert(submissions).values({
          id: submissionId,
          teamId,
          problemStatementId: problemId,
          projectTitle: "Scan fixture",
          abstract: "Scan fixture",
          description: "Scan fixture",
        });
        await tx.insert(submissionFiles).values({
          id: fileId,
          submissionId,
          objectKey,
          objectEtag: uploaded.ETag,
          originalFilename: "fixture.pdf",
          mimeType: "application/pdf",
          sizeBytes: BigInt(bytes.length),
          checksumSha256: checksum,
        });
        await tx.insert(submissionUploads).values({
          objectKey,
          teamId,
          leaderUserId: recipient,
          problemStatementId: problemId,
          originalFilename: "fixture.pdf",
          mimeType: "application/pdf",
          sizeBytes: bytes.length,
          checksumSha256: checksum,
          expiresAt: new Date(),
          consumedAt: new Date(),
        });
      });
      return fileScanJob.parse({
        version: 1,
        type: "file-scan",
        jobId: fileId,
        fileId,
        submissionId,
        correlationId: randomUUID(),
      });
    }

    try {
      await db.insert(users).values({
        id: recipient,
        fullName: "Scan fixture",
        email: `${recipient}@example.com`,
      });
      await db.insert(domains).values({
        id: domainId,
        name: "Scan fixture",
        slug: domainId,
        description: "Fixture",
      });
      await db.insert(problemStatements).values({
        id: problemId,
        domainId,
        title: "Scan fixture",
        referenceCode: problemId,
        description: "Fixture",
      });
      const scanQueue = await createQueue();
      const emailQueue = await createQueue();
      const clean = await fixture(cleanPdf);
      const spoof = await fixture(Buffer.from("Not a PDF"));
      const processor = createScanProcessor({
        database,
        load: (file, abort) =>
          loadArtifact(
            storage,
            env.R2_BUCKET_NAME,
            file,
            env.MAX_UPLOAD_SIZE_BYTES,
            abort,
          ),
        malware: (bytes, abort) => scanForMalware(bytes, socket, abort),
        pdf: inspectPdf,
        presentation: inspectPresentation,
      });
      const unavailable = createScanProcessor({
        database,
        load: (file, abort) =>
          loadArtifact(
            storage,
            env.R2_BUCKET_NAME,
            file,
            env.MAX_UPLOAD_SIZE_BYTES,
            abort,
          ),
        malware: async () => {
          throw new Error("Scanner unavailable");
        },
        pdf: inspectPdf,
        presentation: inspectPresentation,
      });

      await expect(unavailable(clean, signal)).rejects.toThrow();
      expect(
        await db
          .select()
          .from(scanEmailOutbox)
          .where(eq(scanEmailOutbox.fileId, clean.fileId)),
      ).toEqual([]);
      const [pending] = await db
        .select()
        .from(submissionFiles)
        .where(eq(submissionFiles.id, clean.fileId));
      expect(pending.scanStatus).toBe("PENDING_SCAN");
      const [pendingSubmission] = await db
        .select()
        .from(submissions)
        .where(eq(submissions.id, clean.submissionId));
      expect(pendingSubmission.status).toBe("PENDING_SCAN");
      expect(pendingSubmission.submittedAt).toBeNull();

      const consume = createScanConsumer(sqs, scanQueue, processor);
      for (const job of [clean, spoof, clean]) {
        await sqs.send(
          new SendMessageCommand({
            QueueUrl: scanQueue,
            MessageBody: JSON.stringify(job),
          }),
          { abortSignal: signal },
        );
        await consume(signal, signal);
      }
      const [cleanFile] = await db
        .select()
        .from(submissionFiles)
        .where(eq(submissionFiles.id, clean.fileId));
      const [cleanSubmission] = await db
        .select()
        .from(submissions)
        .where(eq(submissions.id, clean.submissionId));
      expect(cleanFile.scanStatus).toBe("CLEAN");
      expect(cleanFile.pdfMetadata).toEqual({
        pageCount: 1,
        title: "Upload fixture",
        producer: "InnoFusion tests",
      });
      expect(cleanSubmission.status).toBe("SUBMITTED");
      expect(cleanSubmission.submittedAt).toBeInstanceOf(Date);

      const [invalidFile] = await db
        .select()
        .from(submissionFiles)
        .where(eq(submissionFiles.id, spoof.fileId));
      const [invalidSubmission] = await db
        .select()
        .from(submissions)
        .where(eq(submissions.id, spoof.submissionId));
      expect(invalidFile).toMatchObject({
        scanStatus: "REJECTED",
        scanRejectionReason: "FORMAT_MISMATCH",
      });
      expect(invalidSubmission.status).toBe("REJECTED");
      const [cleanEmail] = await db
        .select()
        .from(scanEmailOutbox)
        .where(eq(scanEmailOutbox.fileId, clean.fileId));
      expect(cleanEmail.payload.recipientUserId).toBe(recipient);

      expect(
        await dispatchScanEmail(
          database,
          { client: sqs, url: `${emailQueue}-missing` },
          signal,
        ),
      ).toBe(true);
      const pendingEmail = await db
        .select()
        .from(scanEmailOutbox)
        .where(inArray(scanEmailOutbox.fileId, fileIds));
      expect(pendingEmail).toHaveLength(2);
      expect(pendingEmail.every((entry) => entry.publishedAt === null)).toBe(
        true,
      );
      await db
        .update(scanEmailOutbox)
        .set({ nextAttemptAt: new Date(0) })
        .where(inArray(scanEmailOutbox.fileId, fileIds));

      for (const _ of fileIds)
        expect(
          await dispatchScanEmail(
            database,
            { client: sqs, url: emailQueue },
            signal,
          ),
        ).toBe(true);
      const delivered: Record<
        string,
        ReturnType<typeof scanEmailJob.parse>
      > = {};
      for (
        let attempt = 0;
        attempt < 5 && Object.keys(delivered).length < 2;
        attempt++
      ) {
        const batch = await sqs.send(
          new ReceiveMessageCommand({
            QueueUrl: emailQueue,
            WaitTimeSeconds: 2,
            MaxNumberOfMessages: 10,
          }),
          { abortSignal: signal },
        );
        for (const message of batch.Messages ?? []) {
          const job = scanEmailJob.parse(JSON.parse(message.Body ?? ""));
          delivered[job.fileId] = job;
        }
      }
      expect(delivered[clean.fileId]).toEqual(cleanEmail.payload);
      expect(delivered[spoof.fileId]).toMatchObject({
        template: "file-rejected",
        reason: "FORMAT_MISMATCH",
      });
      // Corrupt one published row on purpose. A retry must archive it before contacting SQS.
      await db
        .update(scanEmailOutbox)
        .set({
          publishedAt: null,
          nextAttemptAt: new Date(0),
          payload: { ...cleanEmail.payload, fileId: spoof.fileId },
        })
        .where(eq(scanEmailOutbox.fileId, clean.fileId));
      expect(
        await dispatchScanEmail(
          database,
          { client: sqs, url: emailQueue },
          signal,
        ),
      ).toBe(true);
      const [failed] = await db
        .select()
        .from(scanEmailOutbox)
        .where(eq(scanEmailOutbox.fileId, clean.fileId));
      expect(failed).toMatchObject({
        publishedAt: null,
        failureCode: "INVALID_PAYLOAD",
      });
      expect(failed.failedAt).toBeInstanceOf(Date);
      expect(await processor(clean, signal)).toBe("duplicate");
      expect(
        await dispatchScanEmail(
          database,
          { client: sqs, url: emailQueue },
          signal,
        ),
      ).toBe(false);

      if (process.env.SCARPIN_SCANNER_TEST_SIGNATURE === "1") {
        await expect(
          scanForMalware(
            Buffer.from("InnoFusion scanner integration marker"),
            socket,
            signal,
          ),
        ).rejects.toMatchObject({ reason: "MALWARE_DETECTED" });
      }
    } finally {
      await Promise.allSettled([
        ...queueUrls.map((QueueUrl) =>
          sqs.send(new DeleteQueueCommand({ QueueUrl })),
        ),
        ...objectKeys.map((Key) =>
          storage.send(
            new DeleteObjectCommand({ Bucket: env.R2_BUCKET_NAME, Key }),
          ),
        ),
      ]);
      try {
        await db
          .delete(scanEmailOutbox)
          .where(inArray(scanEmailOutbox.fileId, fileIds));
        await db
          .delete(submissionUploads)
          .where(inArray(submissionUploads.objectKey, objectKeys));
        await db
          .delete(submissionFiles)
          .where(inArray(submissionFiles.id, fileIds));
        await db
          .delete(submissions)
          .where(inArray(submissions.teamId, teamIds));
        await db.delete(teams).where(inArray(teams.id, teamIds));
        await db
          .delete(problemStatements)
          .where(eq(problemStatements.id, problemId));
        await db.delete(domains).where(eq(domains.id, domainId));
        await db.delete(users).where(eq(users.id, recipient));
      } finally {
        await database.close();
      }
    }
  },
  60_000,
);

test.skipIf(process.env.SCARPIN_SCANNER_TEST_SERVICES !== "1")(
  "presentation parser rejects ZIPs with only plausible names and OLE header spoofs",
  async () => {
    const signal = AbortSignal.timeout(15_000);
    const clean = readFileSync(
      new URL("./fixtures/minimal.pptx", import.meta.url),
    );
    const spoofed = readFileSync(
      new URL("./fixtures/spoofed.pptx", import.meta.url),
    );
    await inspectPresentation(clean, ".pptx", signal);
    await expect(
      inspectPresentation(spoofed, ".pptx", signal),
    ).rejects.toMatchObject({
      reason: "INVALID_PRESENTATION",
    });
    const ole = Buffer.alloc(512);
    ole.set(Buffer.from("d0cf11e0a1b11ae1", "hex"));
    await expect(
      inspectPresentation(ole, ".ppt", signal),
    ).rejects.toMatchObject({
      reason: "INVALID_PRESENTATION",
    });
  },
  20_000,
);
