import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createConnection } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { z } from "zod";
import { InvalidArtifact } from "./scan-artifact";

export const pdfMetadata = z.strictObject({
  pageCount: z.int().positive(),
  title: z.string().max(240).nullable(),
  producer: z.string().max(240).nullable(),
});

const execute = promisify(execFile);

export function scanForMalware(
  bytes: Buffer,
  socketPath: string,
  parent: AbortSignal,
) {
  const signal = AbortSignal.any([parent, AbortSignal.timeout(25_000)]);
  signal.throwIfAborted();
  return new Promise<void>((resolve, reject) => {
    const socket = createConnection({ path: socketPath });
    const abort = () => socket.destroy(new Error("Malware scan interrupted."));
    let response = "";
    signal.addEventListener("abort", abort, { once: true });
    socket.once("close", () => {
      signal.removeEventListener("abort", abort);
      reject(new Error("Malware scanner returned no verdict."));
    });
    socket.once("error", () =>
      reject(new Error("Malware scanner unavailable.")),
    );
    socket.once("connect", () => {
      const length = Buffer.alloc(4);
      length.writeUInt32BE(bytes.length);
      socket.write("zINSTREAM\0");
      socket.write(length);
      socket.write(bytes);
      socket.write(Buffer.alloc(4));
    });
    socket.on("data", (chunk: Buffer) => {
      if (response.length + chunk.length > 4096) {
        socket.destroy(new Error("Malware response too large."));
        return;
      }
      response += chunk.toString("utf8");
      const end = response.indexOf("\0");
      if (end < 0) return;
      const reply = response.slice(0, end);
      socket.destroy();
      if (reply === "stream: OK") resolve();
      else if (/^stream: Heuristics\.Encrypted\b.+ FOUND$/.test(reply)) {
        reject(new InvalidArtifact("UNSCANNABLE_CONTENT"));
      } else if (
        /^stream: (?!Heuristics\.Limits\.Exceeded\b).+ FOUND$/.test(reply)
      ) {
        reject(new InvalidArtifact("MALWARE_DETECTED"));
      } else reject(new Error("Malware scanner returned no verdict."));
    });
  });
}

function pdfField(output: string, field: string) {
  const line = output.split("\n").find((value) => value.startsWith(field));
  return (
    line
      ?.slice(field.length)
      .replace(/\p{Cc}/gu, "")
      .trim()
      .slice(0, 240) || null
  );
}

export async function inspectPdf(bytes: Buffer, signal: AbortSignal) {
  signal.throwIfAborted();
  const directory = await mkdtemp(join(tmpdir(), "scarpin-pdf-"));
  try {
    const path = join(directory, "artifact.pdf");
    await writeFile(path, bytes, { mode: 0o600, signal });
    const { stdout } = await execute(
      "/usr/bin/prlimit",
      [
        "--as=536870912",
        "--cpu=8",
        "--",
        "/usr/bin/pdfinfo",
        "-enc",
        "UTF-8",
        path,
      ],
      {
        maxBuffer: 16_384,
        timeout: 8000,
        killSignal: "SIGKILL",
        signal,
        env: { LC_ALL: "C", NODE_ENV: "production" },
      },
    ).catch((error: unknown) => {
      if (
        error instanceof Error &&
        "code" in error &&
        (error.code === 1 || error.code === 3)
      ) {
        throw new InvalidArtifact("INVALID_PDF");
      }
      throw new Error("PDF metadata tool unavailable.");
    });
    if (/^Encrypted:\s+yes\b/m.test(stdout))
      throw new InvalidArtifact("UNSCANNABLE_CONTENT");
    const pageCount = Number(/^Pages:\s+(\d+)$/m.exec(stdout)?.[1]);
    const result = pdfMetadata.safeParse({
      pageCount,
      title: pdfField(stdout, "Title:"),
      producer: pdfField(stdout, "Producer:"),
    });
    if (!result.success) throw new InvalidArtifact("INVALID_PDF");
    return result.data;
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

export async function inspectPresentation(
  bytes: Buffer,
  extension: ".ppt" | ".pptx",
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const directory = await mkdtemp(join(tmpdir(), "scarpin-presentation-"));
  try {
    const path = join(directory, `artifact${extension}`);
    await writeFile(path, bytes, { mode: 0o600, signal });
    await execute(
      "/usr/bin/prlimit",
      [
        "--as=268435456",
        "--cpu=10",
        "--",
        "/usr/bin/python3",
        "-I",
        fileURLToPath(new URL("./check-presentation.py", import.meta.url)),
        extension,
        path,
      ],
      {
        maxBuffer: 8192,
        timeout: 12_000,
        killSignal: "SIGKILL",
        signal,
        env: { LC_ALL: "C", NODE_ENV: "production" },
      },
    ).catch((error: unknown) => {
      if (error instanceof Error && "code" in error && error.code === 10) {
        throw new InvalidArtifact("INVALID_PRESENTATION");
      }
      throw new Error("Presentation validator unavailable.");
    });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
