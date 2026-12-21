import { expect, spyOn, test } from "bun:test";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import {
  ChangeMessageVisibilityCommand,
  DeleteMessageCommand,
  ReceiveMessageCommand,
  SQSClient,
} from "@aws-sdk/client-sqs";
import {
  InvalidArtifact,
  loadArtifact,
  validateArtifact,
} from "./scan-artifact";
import { createScanConsumer } from "./scan-consumer";
import { inspectPdf } from "./scan-tools";

const cleanPdf = readFileSync(new URL("./fixtures/clean.pdf", import.meta.url));

test("checks PDF magic before accepting declared MIME and checksum", () => {
  const bytes = Buffer.from("plain text");
  const metadata = {
    originalFilename: "spoof.pdf",
    mimeType: "application/pdf",
    checksumSha256: createHash("sha256").update(bytes).digest("hex"),
  };
  expect(() => validateArtifact(bytes, metadata)).toThrow(
    new InvalidArtifact("FORMAT_MISMATCH"),
  );
  expect(() => validateArtifact(cleanPdf, metadata)).toThrow(
    new InvalidArtifact("CHECKSUM_MISMATCH"),
  );
  const zipMagic = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
  expect(() =>
    validateArtifact(zipMagic, {
      ...metadata,
      originalFilename: "archive.pptx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    }),
  ).toThrow(new InvalidArtifact("FORMAT_MISMATCH"));
});

test("reads the committed ETag and rejects a stream that exceeds its declared length", async () => {
  const client = new S3Client({ region: "auto" });
  const send = spyOn(client, "send").mockImplementation(
    async (command: unknown) => {
      expect(command).toBeInstanceOf(GetObjectCommand);
      if (!(command instanceof GetObjectCommand))
        throw new Error("Unexpected storage operation.");
      expect(command.input.IfMatch).toBe('"etag"');
      return {
        ETag: '"etag"',
        ContentLength: 1,
        ContentType: "application/pdf",
        Body: {
          transformToWebStream: () =>
            new ReadableStream({
              start(controller) {
                controller.enqueue(Uint8Array.of(1, 2));
                controller.close();
              },
            }),
        },
      };
    },
  );
  try {
    await expect(
      loadArtifact(
        client,
        "test",
        {
          objectKey: "fixture",
          objectEtag: '"etag"',
          mimeType: "application/pdf",
          sizeBytes: 1n,
          originalFilename: "fixture.pdf",
          checksumSha256: "a".repeat(64),
        },
        10,
        AbortSignal.timeout(1000),
      ),
    ).rejects.toMatchObject({ reason: "SIZE_MISMATCH" });
  } finally {
    send.mockRestore();
    client.destroy();
  }
});

test.skipIf(!existsSync("/usr/bin/pdfinfo") || !existsSync("/usr/bin/prlimit"))(
  "extracts bounded PDF page count, title and producer",
  async () => {
    expect(await inspectPdf(cleanPdf, AbortSignal.timeout(5000))).toEqual({
      pageCount: 1,
      title: "Upload fixture",
      producer: "InnoFusion tests",
    });
    await expect(
      inspectPdf(Buffer.from("%PDF-1.4\ninvalid"), AbortSignal.timeout(5000)),
    ).rejects.toMatchObject({ reason: "INVALID_PDF" });
  },
);

for (const renewalFails of [false, true]) {
  test(
    renewalFails
      ? "leaves the receipt unacknowledged after visibility is lost"
      : "renews visibility before acknowledging a durable verdict",
    async () => {
      const client = new SQSClient({ region: "us-east-1" });
      const receipt = "test-receipt";
      const fileId = crypto.randomUUID();
      let acknowledged = false;
      let renewalAttempted = false;
      let processed = false;
      const renewed = Promise.withResolvers<void>();
      const send = spyOn(client, "send").mockImplementation(
        async (command: unknown) => {
          if (command instanceof ReceiveMessageCommand) {
            return {
              Messages: [
                {
                  ReceiptHandle: receipt,
                  Body: JSON.stringify({
                    version: 1,
                    type: "file-scan",
                    jobId: fileId,
                    fileId,
                    submissionId: crypto.randomUUID(),
                    correlationId: crypto.randomUUID(),
                  }),
                },
              ],
            };
          }
          if (command instanceof ChangeMessageVisibilityCommand) {
            renewalAttempted = true;
            expect(command.input.ReceiptHandle).toBe(receipt);
            if (renewalFails) throw new Error("Visibility lost.");
            renewed.resolve();
            return {};
          }
          if (command instanceof DeleteMessageCommand) {
            expect(processed).toBe(true);
            acknowledged = true;
            return {};
          }
          throw new Error("Unexpected SQS command.");
        },
      );
      try {
        const consume = createScanConsumer(
          client,
          "http://queue.invalid",
          async (_job, signal) => {
            if (renewalFails) {
              await new Promise<void>((_, reject) =>
                signal.addEventListener("abort", () => reject(signal.reason), {
                  once: true,
                }),
              );
            } else await renewed.promise;
            processed = true;
            return "clean";
          },
          5,
        );
        await consume(AbortSignal.timeout(2000), AbortSignal.timeout(2000));
        expect(renewalAttempted).toBe(true);
        expect(acknowledged).toBe(!renewalFails);
      } finally {
        send.mockRestore();
        client.destroy();
      }
    },
  );
}

test("discards malformed scan messages with a receipt before looking up any job", async () => {
  const client = new SQSClient({ region: "us-east-1" });
  const sent = spyOn(client, "send").mockImplementation(
    async (command: unknown) => {
      if (command instanceof ReceiveMessageCommand) {
        return {
          Messages: [
            { ReceiptHandle: "invalid-job-receipt", Body: "{bad-json" },
          ],
        };
      }
      if (command instanceof DeleteMessageCommand) {
        expect(command.input.ReceiptHandle).toBe("invalid-job-receipt");
        return {};
      }
      throw new Error("Unexpected queue operation.");
    },
  );
  let ran = false;
  try {
    const consume = createScanConsumer(
      client,
      "http://queue.invalid",
      async () => {
        ran = true;
        return "clean";
      },
    );
    await consume(AbortSignal.timeout(2000), AbortSignal.timeout(2000));
    expect(ran).toBe(false);
    expect(
      sent.mock.calls.some(
        ([command]) => command instanceof DeleteMessageCommand,
      ),
    ).toBe(true);
  } finally {
    sent.mockRestore();
    client.destroy();
  }
});
