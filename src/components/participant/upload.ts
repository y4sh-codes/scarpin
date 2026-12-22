import { z } from "zod";
import {
  completeInput,
  submissionFormats,
  uploadInput,
} from "@/modules/submissions/schema";
import { postJson } from "./api";

const confirmation = z.strictObject({
  submissionId: z.uuid(),
  fileId: z.uuid().nullable(),
  status: z.enum(["PENDING_SCAN", "SUBMITTED", "REJECTED", "EVALUATED"]),
  scanStatus: z.enum(["PENDING_SCAN", "CLEAN", "REJECTED"]).nullable(),
});

export const submissionStatusResponse = z.strictObject({
  submission: confirmation.nullable(),
});
export const submissionDetails = completeInput
  .omit({ objectKey: true })
  .extend({
    problemStatementId: uploadInput.shape.problemStatementId,
  });
type SubmissionDetails = z.output<typeof submissionDetails>;
export type Completion = z.output<typeof completeInput>;

const presignResponse = z.strictObject({
  uploadUrl: z.url({ protocol: /^https?$/ }),
  objectKey: completeInput.shape.objectKey,
  headers: z.strictObject({
    "Content-Type": uploadInput.shape.mimeType,
    "If-None-Match": z.literal("*"),
  }),
});

function fileMetadata(file: File) {
  const extension = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
  const mimeType = Object.entries(submissionFormats).find(
    ([, suffix]) => suffix === extension,
  )?.[0];
  if (
    !mimeType ||
    (file.type &&
      file.type !== "application/octet-stream" &&
      file.type !== mimeType)
  ) {
    throw new Error(
      "Choose a PDF, PPT, or PPTX file with a matching file type.",
    );
  }
  if (file.size === 0 || file.size > 10485760)
    throw new Error("Choose a file between 1 byte and 10 MiB.");
  return { filename: file.name, mimeType, sizeBytes: file.size };
}

function uploadFile(
  url: string,
  headers: z.output<typeof presignResponse>["headers"],
  file: File,
  report: (percent: number) => void,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  return new Promise<void>((resolve, reject) => {
    const upload = new XMLHttpRequest();
    const cancel = () => upload.abort();
    // Set listeners before opening the request for browsers that require it.
    upload.upload.onprogress = ({ loaded }) =>
      report(Math.min(100, Math.round((loaded / file.size) * 100)));
    upload.onload = () => {
      if (upload.status >= 200 && upload.status < 300) resolve();
      else
        reject(
          new Error(
            "Storage refused the upload. Request a new upload and try again.",
          ),
        );
    };
    upload.onerror = () =>
      reject(
        new Error(
          "Could not connect to storage. Check your connection and try again.",
        ),
      );
    upload.ontimeout = () =>
      reject(new Error("The upload timed out. Please try again."));
    upload.onabort = () =>
      reject(signal.reason ?? new Error("The upload was cancelled."));
    upload.onloadend = () => signal.removeEventListener("abort", cancel);
    try {
      upload.open("PUT", url);
      upload.timeout = 120_000;
      for (const [name, value] of Object.entries(headers))
        upload.setRequestHeader(name, value);
      signal.addEventListener("abort", cancel, { once: true });
      signal.throwIfAborted();
      upload.send(file);
    } catch (error) {
      signal.removeEventListener("abort", cancel);
      reject(error);
    }
  });
}

export async function stageUpload(
  details: SubmissionDetails,
  file: File,
  report: (percent: number) => void,
  signal: AbortSignal,
) {
  const metadata = fileMetadata(file);
  if (!uploadInput.shape.filename.safeParse(metadata.filename).success)
    throw new Error("Use a valid file name and choose a problem statement.");
  if (!globalThis.crypto?.subtle)
    throw new Error("Open the portal over HTTPS to upload a submission.");

  const digest = await crypto.subtle.digest(
    "SHA-256",
    await file.arrayBuffer(),
  );
  const checksumSha256 = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  const checked = uploadInput.parse({
    ...metadata,
    teamId: details.teamId,
    problemStatementId: details.problemStatementId,
    checksumSha256,
  });
  signal.throwIfAborted();
  const issued = await postJson(
    "/api/submissions/upload-url",
    presignResponse,
    checked,
    signal,
  );
  await uploadFile(issued.uploadUrl, issued.headers, file, report, signal);
  const { problemStatementId: _problem, ...project } = details;
  return { ...project, objectKey: issued.objectKey };
}

export function finalizeUpload(completion: Completion, signal: AbortSignal) {
  return postJson(
    "/api/submissions/complete",
    confirmation,
    completion,
    signal,
  );
}
