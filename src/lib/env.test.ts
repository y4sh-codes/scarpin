import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { loadDatabaseEnv, loadEmailWorkerEnv, loadRuntimeEnv } from "./env";

const example = parseEnv(
  readFileSync(new URL("../../.env.example", import.meta.url), "utf8"),
);

test("loads the example environment without external services", () => {
  const env = loadRuntimeEnv({ ...example, UNRELATED_HOST_SETTING: "ignored" });

  expect(env.MAX_UPLOAD_SIZE_BYTES).toBe(10485760);
  expect(env.SENTRY_DSN).toBeUndefined();
});

test("reports missing or malformed settings without echoing supplied values", () => {
  expect(() =>
    loadRuntimeEnv({
      ...example,
      DATABASE_URL: undefined,
      BETTER_AUTH_SECRET: "raw-secret",
      DATABASE_POOL_MAX: "1.5",
    }),
  ).toThrow(
    /^Missing or invalid environment settings: DATABASE_URL, DATABASE_POOL_MAX, BETTER_AUTH_SECRET$/,
  );
});

test("requires a storage endpoint or a Cloudflare R2 account", () => {
  expect(() => loadRuntimeEnv({ ...example, R2_ENDPOINT_URL: "" })).toThrow(
    /R2_ACCOUNT_ID/,
  );
});

test("keeps database configuration independent of runtime services", () => {
  expect(
    loadDatabaseEnv({
      DATABASE_URL: example.DATABASE_URL,
      DATABASE_POOL_MAX: example.DATABASE_POOL_MAX,
    }),
  ).toEqual({
    DATABASE_URL:
      "postgresql://innofusion:innofusion-local@127.0.0.1:5432/innofusion",
    DATABASE_POOL_MAX: 10,
  });
});

test("loads the email worker without storage or scanner runtime settings", () => {
  const source = Object.fromEntries(
    Object.entries(example).filter(
      ([key]) =>
        !key.startsWith("R2_") &&
        !key.startsWith("PRESIGNED_") &&
        ![
          "MAX_UPLOAD_SIZE_BYTES",
          "SUBMISSION_DEADLINE_UTC",
          "CLAMD_SOCKET_PATH",
        ].includes(key),
    ),
  );
  const env = loadEmailWorkerEnv(source);
  expect(env).toMatchObject({
    SQS_EMAIL_QUEUE_URL: example.SQS_EMAIL_QUEUE_URL,
    NOTIFICATION_FROM_EMAIL: example.NOTIFICATION_FROM_EMAIL,
  });
});

test("names both AWS credential fields when either one is missing", () => {
  for (const loadEnv of [loadEmailWorkerEnv, loadRuntimeEnv]) {
    for (const missing of ["AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY"]) {
      expect(() => loadEnv({ ...example, [missing]: undefined })).toThrow(
        /^Missing or invalid environment settings: AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY$/,
      );
    }
  }
});

test("rejects an email queue configured as the scan queue", () => {
  for (const loadEnv of [loadEmailWorkerEnv, loadRuntimeEnv]) {
    expect(() =>
      loadEnv({
        ...example,
        SQS_EMAIL_QUEUE_URL: example.SQS_FILE_SCAN_QUEUE_URL,
      }),
    ).toThrow(/^Missing or invalid environment settings: SQS_EMAIL_QUEUE_URL$/);
  }
});
