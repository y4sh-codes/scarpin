import { createHash } from "node:crypto";
import {
  GetObjectCommand,
  type S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import { z } from "zod";
import { submissionFormats } from "./schema";

export const rejectionReason = z.enum([
  "FORMAT_MISMATCH",
  "SIZE_MISMATCH",
  "CHECKSUM_MISMATCH",
  "OBJECT_CHANGED",
  "MALWARE_DETECTED",
  "UNSCANNABLE_CONTENT",
  "INVALID_PDF",
  "INVALID_PRESENTATION",
]);

export class InvalidArtifact extends Error {
  constructor(readonly reason: z.infer<typeof rejectionReason>) {
    super(reason);
  }
}

type Artifact = {
  objectKey: string;
  objectEtag: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: bigint;
  checksumSha256: string;
};

const storageHeaders = z.object({
  ETag: z.string(),
  ContentLength: z.int().nonnegative(),
  ContentType: z.string(),
});

function startsWith(bytes: Buffer, signature: Buffer) {
  return bytes.subarray(0, signature.length).equals(signature);
}

// Inspect only the ZIP central directory. No archive entry is decompressed.
function isPresentationZip(bytes: Buffer) {
  if (!startsWith(bytes, Buffer.from([0x50, 0x4b, 0x03, 0x04]))) return false;
  for (
    let end = bytes.length - 22;
    end >= Math.max(0, bytes.length - 65557);
    end--
  ) {
    if (
      bytes.readUInt32LE(end) !== 0x06054b50 ||
      end + 22 + bytes.readUInt16LE(end + 20) !== bytes.length
    )
      continue;
    const entries = bytes.readUInt16LE(end + 10);
    const offset = bytes.readUInt32LE(end + 16);
    if (
      bytes.readUInt32LE(end + 4) !== 0 ||
      entries !== bytes.readUInt16LE(end + 8) ||
      entries === 65535 ||
      offset + bytes.readUInt32LE(end + 12) !== end
    )
      return false;
    let foundManifest = false;
    let foundPresentation = false;
    let position = offset;
    for (let index = 0; index < entries; index++) {
      if (position + 46 > end || bytes.readUInt32LE(position) !== 0x02014b50)
        return false;
      const nameEnd = position + 46 + bytes.readUInt16LE(position + 28);
      const next =
        nameEnd +
        bytes.readUInt16LE(position + 30) +
        bytes.readUInt16LE(position + 32);
      const local = bytes.readUInt32LE(position + 42);
      if (
        next > end ||
        local + 30 > offset ||
        bytes.readUInt32LE(local) !== 0x04034b50
      )
        return false;
      if (
        (bytes.readUInt16LE(position + 8) & 1) !== 0 ||
        (bytes.readUInt16LE(local + 6) & 1) !== 0
      ) {
        throw new InvalidArtifact("UNSCANNABLE_CONTENT");
      }
      const name = bytes.subarray(position + 46, nameEnd);
      const localNameEnd = local + 30 + bytes.readUInt16LE(local + 26);
      if (
        localNameEnd > offset ||
        !name.equals(bytes.subarray(local + 30, localNameEnd))
      )
        return false;
      if (name.equals(Buffer.from("[Content_Types].xml"))) {
        if (foundManifest) return false;
        foundManifest = true;
      }
      if (name.equals(Buffer.from("ppt/presentation.xml"))) {
        if (foundPresentation) return false;
        foundPresentation = true;
      }
      position = next;
    }
    return position === end && foundManifest && foundPresentation;
  }
  return false;
}

export function validateArtifact(
  bytes: Buffer,
  artifact: Pick<Artifact, "originalFilename" | "mimeType" | "checksumSha256">,
) {
  const extension =
    submissionFormats[artifact.mimeType as keyof typeof submissionFormats];
  if (
    typeof extension !== "string" ||
    !artifact.originalFilename.toLowerCase().endsWith(extension)
  ) {
    throw new InvalidArtifact("FORMAT_MISMATCH");
  }
  const matches =
    extension === ".pdf"
      ? startsWith(bytes, Buffer.from("%PDF-"))
      : extension === ".ppt"
        ? startsWith(bytes, Buffer.from("d0cf11e0a1b11ae1", "hex"))
        : isPresentationZip(bytes);
  if (!matches) throw new InvalidArtifact("FORMAT_MISMATCH");

  const checksumSha256 = createHash("sha256").update(bytes).digest("hex");
  if (checksumSha256 !== artifact.checksumSha256)
    throw new InvalidArtifact("CHECKSUM_MISMATCH");
  return { extension, checksumSha256 };
}

export async function loadArtifact(
  client: S3Client,
  bucket: string,
  artifact: Artifact,
  maxBytes: number,
  parent: AbortSignal,
) {
  if (artifact.sizeBytes < 1n || artifact.sizeBytes > BigInt(maxBytes))
    throw new InvalidArtifact("SIZE_MISMATCH");
  const signal = AbortSignal.any([parent, AbortSignal.timeout(15_000)]);
  signal.throwIfAborted();
  const result = await client
    .send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: artifact.objectKey,
        IfMatch: artifact.objectEtag,
      }),
      { abortSignal: signal },
    )
    .catch((error: unknown) => {
      if (
        error instanceof S3ServiceException &&
        error.$metadata.httpStatusCode === 412
      ) {
        throw new InvalidArtifact("OBJECT_CHANGED");
      }
      throw error;
    });
  if (!result.Body) throw new Error("Missing artifact stream.");

  const reader = result.Body.transformToWebStream().getReader();
  const interrupt = () => void reader.cancel().catch(() => {});
  signal.addEventListener("abort", interrupt, { once: true });
  try {
    signal.throwIfAborted();
    const headers = storageHeaders.parse(result);
    if (headers.ETag !== artifact.objectEtag)
      throw new InvalidArtifact("OBJECT_CHANGED");
    if (headers.ContentType !== artifact.mimeType)
      throw new InvalidArtifact("FORMAT_MISMATCH");
    if (BigInt(headers.ContentLength) !== artifact.sizeBytes)
      throw new InvalidArtifact("SIZE_MISMATCH");

    const bytes = Buffer.alloc(headers.ContentLength);
    let offset = 0;
    for (;;) {
      const { value, done } = await reader.read();
      signal.throwIfAborted();
      if (done) break;
      if (offset + value.byteLength > bytes.length)
        throw new InvalidArtifact("SIZE_MISMATCH");
      bytes.set(value, offset);
      offset += value.byteLength;
    }
    if (offset !== bytes.length) throw new InvalidArtifact("SIZE_MISMATCH");
    return bytes;
  } finally {
    signal.removeEventListener("abort", interrupt);
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
