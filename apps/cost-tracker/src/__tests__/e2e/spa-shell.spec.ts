import { randomUUID } from "node:crypto";

import { ORGANIZATION_ROLES } from "@greendex/auth/permissions";
import { db } from "@greendex/database";
import { account, member, organization, user } from "@greendex/database/schema";
import type { Page } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import { eq, inArray } from "drizzle-orm";

import { expect, registerPrivateValues, test } from "./fixtures/artifact-privacy";

/**
 * The shell above every `/app` page.
 *
 * The tests read surfaces by their region marker and destinations by their test
 * id, never by label text, so a copy change cannot break them.
 */

const suffix = randomUUID();
const partnerOnly = {
  id: randomUUID(),
  email: `spa-shell-${suffix}@example.invalid`,
  organizationId: randomUUID(),
  password: randomUUID(),
};
registerPrivateValues(partnerOnly.password);

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  await page.getByTestId("email").fill(email);
  await page.getByTestId("password").fill(password);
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
    // The mark comes from the client's pathname after hydration; a cold dev
    // compile can take longer than the default assertion window.
    { timeout: 30_000 },
  );
});

test("sidebar hints follow hover and keyboard focus without moving it", async ({
  page,
}) => {
  await page.goto("/app");
  const dashboard = page.getByTestId("destination-dashboard");
  const projects = page.getByTestId("destination-projects");
  const hint = page.getByRole("tooltip").and(page.locator("[data-open]"));
  // A pointer entering the server-rendered link before hydration needs to re-enter.
  await expect(async () => {
    await page.mouse.move(0, 0);
    await dashboard.hover();
    await expect(hint).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15000 });
  await expect(dashboard).toHaveAttribute(
    "aria-labelledby",
    (await hint.getAttribute("id"))!,
  );
  await page.mouse.move(0, 0);
  await dashboard.focus();
  await page.keyboard.press("Tab");
  await expect(projects).toBeFocused();
  await expect(hint).toHaveAttribute(
    "id",
    (await projects.getAttribute("aria-labelledby"))!,
  );
  await page.keyboard.press("Escape");
  await expect(hint).toBeHidden();
  await expect(projects).toBeFocused();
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
  await expect(page.locator('[data-shell-region="panel"]')).not.toBeVisible();

  await page.getByTestId("shell-panel-open").click();
  await expect(page.locator('[data-shell-region="panel"]')).toBeVisible();

  await page.reload();
  await expect(page.locator('[data-shell-region="panel"]')).toBeVisible();

  await page.getByTestId("shell-panel-close").click();
  await expect(page.locator('[data-shell-region="panel"]')).not.toBeVisible();
});

test("the panel empties when no project is selected", async ({ page }) => {
  await page.goto("/app/projects");

  const openTrigger = page.getByTestId("shell-panel-open");
  if (await openTrigger.isVisible()) await openTrigger.click();

  await page.getByTestId("project-list-row").first().click();
  await expect(page.getByTestId("project-panel")).toBeVisible();

  // A soft navigation back to the list must not keep the previous Project in
  // the panel: a parallel slot without a match for the URL would.
  await page.getByTestId("destination-projects").click();
  await expect(page.getByTestId("project-panel-empty")).toBeVisible();
});

test.describe("an Organization that hosts nothing", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test.beforeAll(async () => {
    const now = new Date();
    await db.insert(user).values({
      id: partnerOnly.id,
      name: "SPA Shell Partner",
      email: partnerOnly.email,
      emailVerified: true,
    });
    await db.insert(account).values({
      id: randomUUID(),
      accountId: partnerOnly.id,
      userId: partnerOnly.id,
      providerId: "credential",
      password: await hashPassword(partnerOnly.password),
    });
    await db.insert(organization).values({
      country: "DE",
      id: partnerOnly.organizationId,
      name: `SPA Shell Partner ${suffix}`,
      slug: partnerOnly.organizationId,
      createdAt: now,
    });
    await db.insert(member).values({
      id: randomUUID(),
      userId: partnerOnly.id,
      organizationId: partnerOnly.organizationId,
      role: ORGANIZATION_ROLES.OrganizationOwner,
      createdAt: now,
    });
  });

  test.afterAll(async () => {
    await db
      .delete(organization)
      .where(eq(organization.id, partnerOnly.organizationId));
    await db.delete(user).where(inArray(user.id, [partnerOnly.id]));
  });

  test("sees no Claim Reviews destination", async ({ page }) => {
    await signIn(page, partnerOnly.email, partnerOnly.password);
    await page.goto("/app");

    await expect(
      page.locator('[data-shell-region="destinations"]'),
    ).toBeVisible();
    await expect(page.getByTestId("destination-claims")).toHaveCount(0);
  });
});
