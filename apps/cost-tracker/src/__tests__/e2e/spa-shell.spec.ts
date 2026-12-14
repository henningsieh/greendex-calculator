import { randomUUID } from "node:crypto";

import { ORGANIZATION_ROLES } from "@greendex/auth/permissions";
import { LANGUAGE_CODES } from "@greendex/config/languages";
import { db } from "@greendex/database";
import { account, member, organization, user } from "@greendex/database/schema";
import type { Locator, Page } from "@playwright/test";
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

// Compare fixture User data, not translated UI labels, without printing identity in failures.
async function expectUserData(locator: Locator, value: string) {
  await expect(locator).toBeVisible();
  await expect
    .poll(() =>
      locator.evaluate((element, expected) => {
        const rendered = document.createRange();
        rendered.selectNodeContents(element);
        return rendered.toString().trim() === expected;
      }, value),
    )
    .toBe(true);
}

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

test("changes the theme from the rail and keeps the selected palette across reloads", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/en-GB/app");
  const avatar = page.getByTestId("spa-account-trigger");
  const theme = page.getByTestId("spa-account-theme");
  const violet = page.getByTestId("spa-account-theme-theme-erasmus-violet");
  const system = page.getByTestId("spa-account-theme-system");
  const root = page.locator("html");

  await avatar.press("Enter");
  await page.keyboard.press("ArrowDown");
  await expect(theme).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(system).toBeFocused();
  await expect(system).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("ArrowLeft");
  await expect(theme).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await violet.click();
  await expect(root).toHaveClass(/\btheme-erasmus-violet\b/);
  await expect(avatar).toBeFocused();
  await expect(page).toHaveURL(/\/en-GB\/app$/);

  await page.reload();
  await avatar.click();
  await theme.hover();
  await expect(violet).toHaveAttribute("aria-checked", "true");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(root).toHaveClass(/\btheme-erasmus-violet\b/);
  await system.click();
  await expect(root).toHaveClass(/\btheme-erasmus-dark\b/);
  await page.emulateMedia({ colorScheme: "light" });
  await expect(root).toHaveClass(/\btheme-erasmus-light\b/);

  await avatar.focus();
  await page.keyboard.press("d");
  await avatar.press("Enter");
  await theme.hover();
  await expect(
    page.getByTestId("spa-account-theme-theme-erasmus-dark"),
  ).toHaveAttribute("aria-checked", "true");
});

test.describe("narrow touch screen", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 660 } });

  test("offers all languages and preserves the route, query and fragment when switching", async ({
    page,
  }) => {
    await page.goto("/en-GB/app?keep=one&keep=two#work");
    const avatar = page.getByTestId("spa-account-trigger");
    const language = page.getByTestId("spa-account-language");
    const option = (code: string) =>
      page
        .getByRole("menuitemradio")
        .and(page.getByTestId(`spa-account-language-${code}`));

    await avatar.tap();
    await language.tap();
    await expect(page.getByRole("menuitemradio")).toHaveCount(
      LANGUAGE_CODES.length,
    );
    for (const code of LANGUAGE_CODES) {
      await expect(option(code)).toHaveAttribute("lang", code);
    }
    await expect(option("en-GB")).toHaveAttribute("aria-checked", "true");
    await expect(option("de")).toBeInViewport();
    await option("de").tap();
    await expect(page).toHaveURL(/\/de\/app\?keep=one&keep=two#work$/);

    await avatar.tap();
    await language.tap();
    await expect(option("de")).toHaveAttribute("aria-checked", "true");
    await expect(option("en-GB")).toHaveAttribute("aria-checked", "false");
  });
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

  test("shows the signed-in User on the rail and marks Account settings as current", async ({
    page,
  }) => {
    await signIn(page, partnerOnly.email, partnerOnly.password);
    await page.goto("/en-GB/app");
    const avatar = page.getByTestId("spa-account-trigger");
    const settings = page.getByTestId("spa-account-settings");
    await expectUserData(avatar, "SS");
    await avatar.press("Enter");
    await expect(settings).toBeFocused();
    await expectUserData(
      page.getByTestId("spa-account-name"),
      "SPA Shell Partner",
    );
    await expectUserData(
      page.getByTestId("spa-account-email"),
      partnerOnly.email,
    );
    const destinationLinks = page
      .getByRole("menuitem")
      .and(page.locator("[href]"));
    await expect(destinationLinks).toHaveCount(1);
    await expect(settings).not.toHaveAttribute("aria-current", "page");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/en-GB\/app\/settings$/);
    await avatar.click();
    await expect(settings).toHaveAttribute("aria-current", "page");
    await page.keyboard.press("Escape");
    await expect(avatar).toBeFocused();
  });

  test("confirms logout, stays signed in after a failure, and retries to the localized landing page", async ({
    page,
  }) => {
    await signIn(page, partnerOnly.email, partnerOnly.password);
    await page.goto("/de/app");
    let requests = 0;
    let releaseFirstRequest!: () => void;
    const firstRequest = new Promise<void>((resolve) => {
      releaseFirstRequest = resolve;
    });
    await page.route("**/api/rpc/authentication/signOut", async (route) => {
      requests += 1;
      if (requests === 1) {
        await firstRequest;
        await route.fulfill({ status: 500, json: {} });
      } else {
        await route.continue();
      }
    });

    const avatar = page.getByTestId("spa-account-trigger");
    const logout = page.getByTestId("spa-account-logout");
    const dialog = page.getByRole("dialog");
    const cancel = dialog.getByTestId("confirm-dialog-cancel");
    const execute = dialog.getByTestId("confirm-dialog-execute");

    await avatar.press("Enter");
    await page.keyboard.press("End");
    await expect(logout).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(cancel).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dialog).toBeHidden();
    await expect(avatar).toBeFocused();
    expect(requests).toBe(0);

    await avatar.click();
    await logout.click();
    await execute.click();
    try {
      await expect(dialog).toBeHidden();
      await expect(avatar).toHaveAttribute("aria-busy", "true");
      await expect.poll(() => requests).toBe(1);
      await avatar.click();
      await expect(logout).toBeDisabled();
      await logout.press("Enter");
      await expect(dialog).toBeHidden();
      expect(requests).toBe(1);
      await page.keyboard.press("Escape");
    } finally {
      releaseFirstRequest();
    }

    await expect(page.getByTestId("spa-notification")).toHaveAttribute(
      "data-type",
      "error",
    );
    await expect(page).toHaveURL(/\/de\/app$/);
    await avatar.click();
    await expect(logout).toBeEnabled();
    await logout.click();
    await execute.click();
    await expect(page).toHaveURL(/\/de\/?$/);
    expect(requests).toBe(2);
    await page.goto("/de/app");
    await expect(page).toHaveURL(/\/login(?:\?|$)/);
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
