import { SEED_USER } from "@greendex/auth/seed-user";
import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures/artifact-privacy";

/**
 * The shell above every `/app` page.
 *
 * The tests read surfaces by their region marker and destinations by their
 * test id, never by label text, so a copy change cannot break them.
 */

async function signIn(page: Page, email: string) {
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  await page.getByTestId("email").fill(email);
  await page.getByTestId("password").fill(SEED_USER.password);
  await page.getByTestId("auth-submit").click();
  await page.waitForURL(/\/app|\/projects/);
}

test("the shell renders its surfaces around the Dashboard", async ({ page }) => {
  await page.goto("/app");

  await expect(page.locator('[data-shell-region="destinations"]')).toBeVisible();
  await expect(page.locator('[data-shell-region="work"]')).toBeVisible();
  await expect(page.getByTestId("destination-dashboard")).toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("choosing Projekte fills the context column and the middle", async ({
  page,
}) => {
  await page.goto("/app");
  await page.getByTestId("destination-projects").click();

  await expect(page.locator('[data-shell-region="context"]')).toBeVisible();
  await expect(page.getByTestId("projects-index")).toBeVisible();
  await expect(page.getByTestId("destination-projects")).toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("the side panel stays open across a reload", async ({ page }) => {
  await page.goto("/app/projects");
  await expect(page.locator('[data-shell-region="panel"]')).toHaveCount(0);

  await page.getByTestId("shell-panel-open").click();
  await expect(page.locator('[data-shell-region="panel"]')).toBeVisible();

  await page.reload();
  await expect(page.locator('[data-shell-region="panel"]')).toBeVisible();

  await page.getByTestId("shell-panel-close").click();
  await expect(page.locator('[data-shell-region="panel"]')).toHaveCount(0);
});

test.describe("a Partner without hosting rights", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("sees no Claim Reviews destination", async ({ page }) => {
    await signIn(page, "seed-cost-tracker-partner-owner@example.org");
    await page.goto("/app");

    await expect(page.getByTestId("destination-projects")).toBeVisible();
    await expect(page.getByTestId("destination-claims")).toHaveCount(0);
  });
});
