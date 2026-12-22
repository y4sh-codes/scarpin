import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";

const fixture = readFileSync("src/modules/submissions/fixtures/clean.pdf");

async function register(page: Page, name: string, route = "/sign-up") {
  await page.goto(route);
  await page.getByLabel("Full name").fill(name);
  await page.getByLabel("Email").fill(`portal-${randomUUID()}@example.com`);
  await page.getByLabel("Password").fill(randomUUID());
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/team(?:#.*)?$/);
}

test("leader and teammate finish a direct upload and see the scanner verdict", async ({
  browser,
  page,
}) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/domains");
  await page.getByRole("button", { name: /Campus Sustainability/ }).click();
  await expect(
    page.getByRole("heading", { name: "Track reusable food containers" }),
  ).toBeVisible();
  await expect(page.getByText("Civic Technology")).toHaveCount(0);

  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(`missing-${randomUUID()}@example.com`);
  await page.getByLabel("Password").fill(randomUUID());
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText(
    "The email or password is incorrect.",
  );
  await register(page, "Portal Leader");
  await page.getByRole("button", { name: "Create team" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Team name").fill("Browser Test Team");
  await dialog
    .getByLabel("Domain")
    .selectOption({ label: "Campus Sustainability" });
  await dialog.getByRole("button", { name: "Create team" }).click();
  await expect(
    page.getByRole("heading", { name: "Browser Test Team" }),
  ).toBeVisible();
  await expect(
    page.getByRole("list", { name: "Four team slots" }).getByRole("listitem"),
  ).toHaveCount(4);
  await expect(page.getByText("1 of 4 members")).toBeVisible();
  await page.getByRole("button", { name: "Copy link" }).click();
  await expect(page.getByText("Invite link copied.")).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  const invite = new URL(link);
  expect(invite.pathname).toBe("/sign-in");
  expect(invite.search).toBe("");
  expect(invite.hash).toMatch(/^#invite=/);

  const teammateContext = await browser.newContext({ baseURL: invite.origin });
  try {
    const teammate = await teammateContext.newPage();
    await teammate.goto(link);
    const registerLink = `/sign-up${invite.hash}`;
    await expect(
      teammate.getByRole("link", { name: "Create an account" }),
    ).toHaveAttribute("href", registerLink);
    await register(teammate, "Portal Teammate", registerLink);
    await expect(teammate.getByLabel("Invite code or link")).not.toHaveValue(
      "",
    );
    await teammate.getByRole("button", { name: "Join team" }).click();
    await expect(
      teammate.getByRole("heading", { name: "Browser Test Team" }),
    ).toBeVisible();
    await expect(page.getByText("2 of 4 members")).toBeVisible();
    await expect(
      teammate.getByRole("button", { name: "Copy code" }),
    ).toHaveCount(0);
    await teammate.getByRole("link", { name: "Open submission" }).click();
    await expect(
      teammate.getByRole("heading", { name: "Awaiting submission" }),
    ).toBeVisible();

    let failedCompletion: string | null = null;
    await page.route("**/api/submissions/complete", async (route) => {
      if (failedCompletion === null) {
        failedCompletion = route.request().postData();
        await route.fulfill({
          status: 503,
          json: {
            error: { code: "TEMPORARY", message: "Please retry completion." },
          },
        });
      } else {
        expect(route.request().postData()).toBe(failedCompletion);
        await route.continue();
      }
    });
    await page.getByRole("link", { name: "Open submission" }).click();
    await page
      .getByLabel("Problem statement")
      .selectOption({ label: "Track reusable food containers" });
    await page.getByLabel("Project title").fill("Reusable campus kits");
    await page.getByLabel("Abstract").fill("Reuse tracking for the cafeteria.");
    await page
      .getByLabel("Description")
      .fill("Measure the return rate over one week.");
    await page.getByLabel("Project file").setInputFiles({
      name: "project.pdf",
      mimeType: "application/pdf",
      buffer: fixture,
    });
    const put = page.waitForRequest(
      (request) =>
        request.method() === "PUT" && new URL(request.url()).port === "9000",
    );
    const sign = page.waitForRequest((request) =>
      request.url().endsWith("/api/submissions/upload-url"),
    );
    await page.getByRole("button", { name: "Upload and submit" }).click();
    const storageRequest = await put;
    expect(await storageRequest.allHeaders()).toMatchObject({
      "content-type": "application/pdf",
      "if-none-match": "*",
    });
    expect((await storageRequest.response())?.ok()).toBe(true);
    expect((await sign).postDataJSON()).toMatchObject({
      sizeBytes: fixture.length,
      mimeType: "application/pdf",
    });
    expect((await sign).postData()?.length).toBeLessThan(500);
    await expect(page.getByRole("alert")).toContainText(
      "Please retry completion.",
    );
    await page.getByRole("button", { name: "Retry finalization" }).click();
    await expect(page.getByText("Submitted", { exact: true })).toBeVisible({
      timeout: 30_000,
    });
    await expect(teammate.getByText("Submitted", { exact: true })).toBeVisible({
      timeout: 30_000,
    });
    await expect(teammate.getByLabel("Project file")).toHaveCount(0);
  } finally {
    await teammateContext.close();
  }
});
