import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { defineConfig, devices } from "@playwright/test";

// Playwright's Node workers also need the connection settings for teardown.
if (existsSync(".env")) loadEnvFile();

const port = 3000;
const origin = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./tests/browser",
  testMatch: "**/*.e2e.ts",
  timeout: 100_000,
  expect: { timeout: 15_000 },
  workers: 1,
  use: {
    ...devices["Desktop Chrome"],
    baseURL: origin,
  },
  webServer: {
    command: `bun run dev --hostname 127.0.0.1 --port ${port}`,
    env: {
      APP_URL: origin,
      NEXT_PUBLIC_APP_URL: origin,
      BETTER_AUTH_URL: origin,
    },
    url: `${origin}/api/health`,
    timeout: 120_000,
  },
});
