import { and, eq, isNotNull } from "drizzle-orm";
import type { z } from "zod";
import type { openDatabase } from "../../db";
import {
  scanEmailOutbox,
  submissionFiles,
  submissions,
  submissionUploads,
} from "../../db/schema";
import { scanEmailJob } from "../notifications/schema";
import { InvalidArtifact, validateArtifact } from "./scan-artifact";
import type { loadArtifact, rejectionReason } from "./scan-artifact";
import type { fileScanJob } from "./scan-job";
import type { inspectPdf, inspectPresentation } from "./scan-tools";

type Database = ReturnType<typeof openDatabase>;
type Transaction = Parameters<Parameters<Database["db"]["transaction"]>[0]>[0];
type Job = z.infer<typeof fileScanJob>;
type Verdict =
  | {
      kind: "clean";
      checksum: string;
      pdf: Awaited<ReturnType<typeof inspectPdf>> | null;
    }
  | { kind: "rejected"; reason: z.infer<typeof rejectionReason> };

async function findArtifact(tx: Transaction, job: Job, lock: boolean) {
  const query = tx
    .select({
      objectKey: submissionFiles.objectKey,
      teamId: submissions.teamId,
      objectEtag: submissionFiles.objectEtag,
      originalFilename: submissionFiles.originalFilename,
      mimeType: submissionFiles.mimeType,
      sizeBytes: submissionFiles.sizeBytes,
      checksumSha256: submissionFiles.checksumSha256,
      scanStatus: submissionFiles.scanStatus,
      submissionStatus: submissions.status,
      uploaderId: submissionUploads.leaderUserId,
    })
    .from(submissionFiles)
    .innerJoin(submissions, eq(submissions.id, submissionFiles.submissionId))
    .innerJoin(
      submissionUploads,
      and(
        eq(submissionUploads.objectKey, submissionFiles.objectKey),
        eq(submissionUploads.teamId, submissions.teamId),
        eq(
          submissionUploads.problemStatementId,
          submissions.problemStatementId,
        ),
        isNotNull(submissionUploads.consumedAt),
      ),
    )
    .where(
      and(
        eq(submissionFiles.id, job.fileId),
        eq(submissions.id, job.submissionId),
      ),
    );
  const [file] = lock
    ? await query.for("update", { of: [submissionFiles, submissions] })
    : await query;
  if (!file?.objectEtag)
    throw new Error("Scan job does not identify a committed upload.");
  if (!file.objectKey.startsWith(`submissions/${file.teamId}/`))
    throw new Error("Invalid stored object namespace.");
  return { ...file, objectEtag: file.objectEtag };
}

async function hasRecordedVerdict(
  tx: Transaction,
  job: Job,
  file: Awaited<ReturnType<typeof findArtifact>>,
) {
  if (
    file.scanStatus === "PENDING_SCAN" &&
    file.submissionStatus === "PENDING_SCAN"
  )
    return false;
  const consistent =
    (file.scanStatus === "CLEAN" &&
      (file.submissionStatus === "SUBMITTED" ||
        file.submissionStatus === "EVALUATED")) ||
    (file.scanStatus === "REJECTED" && file.submissionStatus === "REJECTED");
  const [notification] = await tx
    .select({
      payload: scanEmailOutbox.payload,
      failedAt: scanEmailOutbox.failedAt,
    })
    .from(scanEmailOutbox)
    .where(eq(scanEmailOutbox.fileId, job.fileId));
  // A terminal publisher failure is retained for repair. Re-scanning cannot repair that payload.
  if (consistent && notification?.failedAt) return true;
  const recorded = scanEmailJob.safeParse(notification?.payload);
  if (
    !consistent ||
    !recorded.success ||
    recorded.data.fileId !== job.fileId ||
    recorded.data.submissionId !== job.submissionId ||
    recorded.data.recipientUserId !== file.uploaderId ||
    recorded.data.template !==
      (file.scanStatus === "CLEAN" ? "submission-clean" : "file-rejected")
  ) {
    throw new Error("Scan verdict does not have a recoverable notification.");
  }
  return true;
}

type ScanDependencies = {
  database: Database;
  load: (
    file: Parameters<typeof loadArtifact>[2],
    signal: AbortSignal,
  ) => Promise<Buffer>;
  malware: (bytes: Buffer, signal: AbortSignal) => Promise<void>;
  pdf: typeof inspectPdf;
  presentation: typeof inspectPresentation;
};

export function createScanProcessor({
  database,
  load,
  malware,
  pdf,
  presentation,
}: ScanDependencies) {
  return async (job: Job, signal: AbortSignal) => {
    const transaction = <T>(operation: (tx: Transaction) => Promise<T>) =>
      database.transactionWithSignal(
        AbortSignal.any([signal, AbortSignal.timeout(6000)]),
        operation,
      );
    const original = await transaction(async (tx) => {
      const file = await findArtifact(tx, job, true);
      return (await hasRecordedVerdict(tx, job, file)) ? null : file;
    });
    if (!original) return "duplicate";

    let verdict: Verdict;
    try {
      const bytes = await load(original, signal);
      const { extension, checksumSha256 } = validateArtifact(bytes, original);
      await malware(bytes, signal);
      if (extension !== ".pdf") await presentation(bytes, extension, signal);
      verdict = {
        kind: "clean",
        checksum: checksumSha256,
        pdf: extension === ".pdf" ? await pdf(bytes, signal) : null,
      };
    } catch (error) {
      signal.throwIfAborted();
      if (!(error instanceof InvalidArtifact)) throw error;
      verdict = { kind: "rejected", reason: error.reason };
    }

    return transaction(async (tx) => {
      const current = await findArtifact(tx, job, true);
      if (await hasRecordedVerdict(tx, job, current)) return "duplicate";
      if (
        current.objectKey !== original.objectKey ||
        current.objectEtag !== original.objectEtag ||
        current.checksumSha256 !== original.checksumSha256 ||
        current.uploaderId !== original.uploaderId ||
        current.sizeBytes !== original.sizeBytes ||
        current.mimeType !== original.mimeType ||
        current.originalFilename !== original.originalFilename
      ) {
        throw new Error("Committed artifact changed during the scan.");
      }

      const now = new Date();
      const clean = verdict.kind === "clean";
      await tx
        .update(submissionFiles)
        .set(
          verdict.kind === "clean"
            ? {
                scanStatus: "CLEAN",
                checksumSha256: verdict.checksum,
                pdfMetadata: verdict.pdf,
              }
            : { scanStatus: "REJECTED", scanRejectionReason: verdict.reason },
        )
        .where(eq(submissionFiles.id, job.fileId));
      await tx
        .update(submissions)
        .set({
          status: clean ? "SUBMITTED" : "REJECTED",
          submittedAt: clean ? now : null,
          updatedAt: now,
        })
        .where(eq(submissions.id, job.submissionId));

      const template = clean ? "submission-clean" : "file-rejected";
      const payload = scanEmailJob.parse({
        version: 1,
        template,
        deliveryKey: `${template}:${job.fileId}:${current.uploaderId}`,
        fileId: job.fileId,
        submissionId: job.submissionId,
        recipientUserId: current.uploaderId,
        correlationId: job.correlationId,
        traceparent: job.traceparent,
        ...(verdict.kind === "rejected" ? { reason: verdict.reason } : {}),
      });
      await tx.insert(scanEmailOutbox).values({ fileId: job.fileId, payload });
      return verdict.kind;
    });
  };
}
