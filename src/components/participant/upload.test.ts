import { expect, spyOn, test } from "bun:test";
import { createHash } from "node:crypto";
import { finalizeUpload, stageUpload } from "./upload";

test("uploads the original file directly and retries completion with the same object", async () => {
  const teamId = "9a2fee42-42fa-405a-a232-d31fecb7981d";
  const problemStatementId = "300b9f3d-ddee-4300-863a-0ac948e904c2";
  const fileId = "620e8569-a541-4bd3-b1a7-de8a9673a323";
  const objectKey = `submissions/${teamId}/${fileId}`;
  const uploadUrl = "https://storage.example/object";
  const file = new File(["fixture"], "project.pdf", {
    type: "application/pdf",
  });
  const project = {
    teamId,
    projectTitle: "Test project",
    abstract: "Project abstract",
    description: "Project description",
  };
  const requests: { path: string; body: unknown }[] = [];
  const fetchMock = spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(
      async (...[input, options]: Parameters<typeof fetch>) => {
        requests.push({
          path: String(input),
          body: JSON.parse(String(options?.body)),
        });
        if (requests.length === 1) {
          return Response.json({
            uploadUrl,
            objectKey,
            headers: { "Content-Type": file.type, "If-None-Match": "*" },
          });
        }
        if (requests.length === 2) {
          return Response.json(
            { error: { code: "UNAVAILABLE", message: "Retry completion." } },
            { status: 503 },
          );
        }
        return Response.json({
          submissionId: "e60bb098-4ac7-4ea8-9d02-289b135537a6",
          fileId,
          status: "PENDING_SCAN",
          scanStatus: "PENDING_SCAN",
        });
      },
      { preconnect: fetch.preconnect },
    ),
  );

  const progress: number[] = [];
  const headers: Record<string, string> = {};
  let uploaded = 0;
  class StorageRequest {
    status = 200;
    upload = { onprogress: (_event: { loaded: number }) => {} };
    onload = () => {};
    onloadend = () => {};

    open(method: string, url: string) {
      expect(method).toBe("PUT");
      expect(url).toBe(uploadUrl);
    }

    setRequestHeader(name: string, value: string) {
      headers[name] = value;
    }

    send(body: File) {
      expect(body).toBe(file);
      uploaded++;
      this.upload.onprogress({ loaded: 3 });
      this.upload.onprogress({ loaded: file.size });
      this.onload();
      this.onloadend();
    }
  }
  const previous = Object.getOwnPropertyDescriptor(
    globalThis,
    "XMLHttpRequest",
  );
  Object.defineProperty(globalThis, "XMLHttpRequest", {
    configurable: true,
    value: StorageRequest,
  });
  try {
    const signal = new AbortController().signal;
    const completion = await stageUpload(
      { ...project, problemStatementId },
      file,
      (percent) => progress.push(percent),
      signal,
    );

    await expect(finalizeUpload(completion, signal)).rejects.toThrow(
      "Retry completion.",
    );
    expect((await finalizeUpload(completion, signal)).status).toBe(
      "PENDING_SCAN",
    );
    expect(uploaded).toBe(1);
    expect(progress).toEqual([43, 100]);
    expect(headers).toEqual({
      "Content-Type": file.type,
      "If-None-Match": "*",
    });
    expect(requests).toEqual([
      {
        path: "/api/submissions/upload-url",
        body: {
          teamId,
          problemStatementId,
          filename: file.name,
          mimeType: file.type,
          sizeBytes: file.size,
          checksumSha256: createHash("sha256").update("fixture").digest("hex"),
        },
      },
      { path: "/api/submissions/complete", body: { ...project, objectKey } },
      { path: "/api/submissions/complete", body: { ...project, objectKey } },
    ]);
  } finally {
    fetchMock.mockRestore();
    if (previous) Object.defineProperty(globalThis, "XMLHttpRequest", previous);
    else Reflect.deleteProperty(globalThis, "XMLHttpRequest");
  }
});
