import { randomUUID } from "node:crypto";

import { ORGANIZATION_ROLES } from "@greendex/auth/permissions";
import { LANGUAGE_CODES } from "@greendex/config/languages";
import { db } from "@greendex/database";
import {
  account,
  member,
  organization,
  partnerCoordinatorAssignmentsTable,
  projectPartnerOrganizationsTable,
  user,
} from "@greendex/database/schema";
import type { Locator, Page } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import { eq, inArray } from "drizzle-orm";

import { THEMES } from "@/lib/themes";

import { expect, registerPrivateValues, test } from "./fixtures/artifact-privacy";
import { trackNextDevValidation } from "./fixtures/next-dev-validation";
import { PartnersWorkspaceFixture } from "./fixtures/partners-workspace";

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

/**
 * The account trigger stays disabled until hydration attaches the menu
 * handlers, so enabled is the hydration-ready signal. A keyboard press
 * sent while it is still disabled cannot focus the trigger and the
 * keystroke is lost; once open, focus lands on the first menu item.
 * Every keyboard opening awaits both instead of racing a cold load (#506).
 */
async function openAccountMenu(avatar: Locator) {
  await expect(avatar).toBeEnabled();
  await avatar.press("Enter");
  await expect(avatar.page().getByTestId("spa-account-settings")).toBeFocused();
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
  const overview = page.getByTestId("spa-tab-overview");
  const projects = page.getByTestId("spa-tab-projects");
  await expect(overview).toHaveAttribute("aria-selected", "true");
  await projects.click();
  await expect(page.getByTestId("spa-panel-projects")).toBeVisible();
  await projects.press("ArrowLeft");
  await expect(overview).toBeFocused();
  await expect(page.getByTestId("spa-panel-overview")).toBeVisible();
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

test("only navigation uses a pointer; menu and editor actions keep their native affordances", async ({
  page,
}) => {
  await page.goto("/app");
  const avatar = page.getByTestId("spa-account-trigger");
  await expect(avatar).toBeEnabled();
  await expect(avatar).toHaveCSS("cursor", "default");
  await expect(page.getByTestId("destination-projects")).toHaveCSS(
    "cursor",
    "pointer",
  );
  await avatar.click();
  const settings = page.getByTestId("spa-account-settings");
  await settings.hover();
  await expect(settings).toHaveCSS("cursor", "pointer");
  await expect(settings).toHaveCSS("text-decoration-line", "none");
  for (const action of ["theme", "language", "logout"]) {
    await expect(page.getByTestId(`spa-account-${action}`)).toHaveCSS(
      "cursor",
      "default",
    );
  }
  await settings.click();
  const edit = page.getByTestId("spa-settings-edit-name");
  await expect(edit).toHaveCSS("cursor", "default");
  await edit.click();
  await expect(page.getByTestId("spa-settings-name-input")).toHaveCSS(
    "cursor",
    "text",
  );
  await expect(page.getByRole("complementary").getByRole("separator")).toHaveCSS(
    "cursor",
    "col-resize",
  );
  await expect(page.getByTestId("shell-panel-close")).toHaveCSS(
    "cursor",
    "default",
  );
  await avatar.click();
  await expect(settings).toHaveCSS("cursor", "default");
  await page.getByTestId("spa-account-logout").click();
  await expect(page.getByTestId("confirm-dialog-execute")).toHaveCSS(
    "cursor",
    "default",
  );
  await page.getByTestId("confirm-dialog-cancel").click();
  await expect(avatar).toBeFocused();
});

test("changes the theme from the rail and keeps the selected palette across reloads", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/en-GB/app");
  const avatar = page.locator(
    '[data-testid="spa-account-trigger"]:not([disabled])',
  );
  const theme = page.getByTestId("spa-account-theme");
  const violet = page.getByTestId("spa-account-theme-theme-erasmus-violet");
  const system = page.getByTestId("spa-account-theme-system");
  const root = page.locator("html");

  await openAccountMenu(avatar);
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
  await openAccountMenu(avatar);
  await theme.hover();
  await expect(
    page.getByTestId("spa-account-theme-theme-erasmus-dark"),
  ).toHaveAttribute("aria-checked", "true");
});

async function expectReadableOptions(panel: Locator, count: number) {
  const rows = panel.locator("[data-preference-option]");
  await expect(rows).toHaveCount(count);
  await expect
    .poll(() =>
      rows.evaluateAll((options) => {
        let bottom = 0;
        return options.every((option) => {
          const row = option.getBoundingClientRect();
          const label = option
            .querySelector("[data-preference-label]")
            ?.getBoundingClientRect();
          const radio = option
            .querySelector('[role="radio"]')
            ?.getBoundingClientRect();
          const previousBottom = bottom;
          bottom = row.bottom;
          return (
            label &&
            radio &&
            row.top >= previousBottom - 1 &&
            row.height >= 44 &&
            label.width > 0 &&
            label.height <= 60 &&
            label.top >= row.top &&
            label.bottom <= row.bottom &&
            label.right <= radio.left &&
            radio.right <= row.right &&
            option.scrollWidth <= option.clientWidth &&
            option.scrollHeight <= option.clientHeight
          );
        });
      }),
    )
    .toBe(true);
}

test("Settings rows contain readable labels, previews, flags and a keyboard-operable shortcut", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto("/app/settings");
  const panel = page.getByRole("complementary");
  await page.getByTestId("spa-settings-edit-appearance").click();
  await expectReadableOptions(panel, THEMES.length + 1);
  for (const { value } of THEMES) {
    const preview = panel.locator(`[data-theme-preview="${value}"]`);
    await expect(preview).toBeVisible();
    expect((await preview.boundingBox())!.width).toBeGreaterThan(64);
  }
  const shortcut = panel.getByRole("switch");
  await shortcut.focus();
  for (const checked of [false, true]) {
    await shortcut.press("Space");
    await expect(shortcut).toBeChecked({ checked });
    await expect(shortcut).toBeFocused();
    await expect
      .poll(() =>
        shortcut.evaluate((track) => {
          const thumb = track
            .querySelector('[data-slot="switch-thumb"]')!
            .getBoundingClientRect();
          const bounds = track.getBoundingClientRect();
          return (
            thumb.left > bounds.left &&
            thumb.right < bounds.right &&
            thumb.top > bounds.top &&
            thumb.bottom < bounds.bottom &&
            parseFloat(getComputedStyle(track).borderRadius) >= bounds.height / 2
          );
        }),
      )
      .toBe(true);
  }
  await page.getByTestId("spa-settings-edit-language").click();
  await expectReadableOptions(panel, LANGUAGE_CODES.length);
  await expect(panel.locator("[data-preference-option] label svg")).toHaveCount(
    LANGUAGE_CODES.length,
  );
  expect(errors).toEqual([]);
});

test.describe("narrow touch screen", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 660 } });

  test("offers all languages and preserves the route, query and fragment when switching", async ({
    page,
  }) => {
    await page.goto("/en-GB/app?keep=one&keep=two#work");
    const avatar = page
      .getByRole("button")
      .and(page.getByTestId("spa-account-trigger"));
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

  test("Settings editors fill the work area and share persisted preferences with the rail", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/de/app/settings?keep=one#work");
    const appearance = page.getByTestId("spa-settings-edit-appearance");
    const language = page
      .getByRole("button")
      .and(page.getByTestId("spa-settings-edit-language"));
    const name = page.getByTestId("spa-settings-edit-name");
    const close = page.getByTestId("shell-panel-close");
    const panel = page.getByRole("complementary");
    const avatar = page.getByTestId("spa-account-trigger");
    const root = page.locator("html");
    await appearance.tap();
    await expect(appearance).toBeHidden();
    await expect(panel).toBeInViewport({ ratio: 1 });
    const work = page.getByRole("main");
    await expect
      .poll(async () => (await panel.boundingBox())?.width)
      .toBe((await work.boundingBox())?.width);
    await expectReadableOptions(panel, THEMES.length + 1);
    await expect(page.getByTestId("shell-panel-expand")).toBeHidden();
    await expect(panel.getByRole("separator")).toHaveCount(0);
    const tabs = panel.getByRole("tablist");
    await expect(tabs.getByRole("tab")).toHaveCount(3);
    await tabs.getByTestId("spa-settings-tab-language").tap();
    await expect(page.getByTestId("spa-settings-language-de")).toBeChecked();
    await tabs.getByTestId("spa-settings-tab-name").tap();
    await expect(page.getByTestId("spa-settings-name-input")).toBeVisible();
    await tabs.getByTestId("spa-settings-tab-appearance").tap();
    const system = page.getByTestId("spa-settings-theme-system");
    await expect(system).toBeChecked();
    for (const { value } of THEMES) {
      await panel.locator(`[data-theme-preview="${value}"]`).tap();
      await expect(page.getByTestId(`spa-settings-theme-${value}`)).toBeChecked();
      await expect(root).toHaveClass(new RegExp(`\\b${value}\\b`));
    }
    const shortcut = page
      .getByRole("switch")
      .and(page.getByTestId("spa-settings-theme-shortcut"));
    await shortcut.tap();
    await expect(shortcut).not.toBeChecked();
    await close.tap();
    await expect(appearance).toBeFocused();
    await openAccountMenu(avatar);
    const themeMenu = page.getByTestId("spa-account-theme");
    await expect(themeMenu).toBeInViewport({ ratio: 1 });
    await themeMenu.tap();
    await expect(
      page.getByTestId("spa-account-theme-theme-erasmus-violet"),
    ).toHaveAttribute("aria-checked", "true");
    await page.getByTestId("spa-account-theme-system").tap();
    await expect(root).toHaveClass(/\btheme-erasmus-light\b/);
    await page.reload();
    await expect(panel).toBeHidden();
    await appearance.tap();
    await expect(system).toBeChecked();
    await expect(shortcut).not.toBeChecked();
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(root).toHaveClass(/\btheme-erasmus-dark\b/);
    await page.keyboard.press("d");
    await expect(root).toHaveClass(/\btheme-erasmus-dark\b/);
    await shortcut.tap();
    await close.tap();
    await name.tap();
    const input = page.getByTestId("spa-settings-name-input");
    await expect(input).toBeFocused();
    await input.press("d");
    await expect(root).toHaveClass(/\btheme-erasmus-dark\b/);
    await page.getByTestId("spa-settings-cancel").tap();
    await page.keyboard.press("d");
    await expect(root).toHaveClass(/\btheme-erasmus-light\b/);

    await language.tap();
    await expectReadableOptions(panel, LANGUAGE_CODES.length);
    await expect(page.getByTestId("spa-settings-language-de")).toBeChecked();
    await page.getByTestId("spa-settings-language-fr").tap();
    await expect(page).toHaveURL(/\/fr\/app\/settings\?keep=one#work$/);
    await expect(
      page.getByTestId("spa-settings-saved-language").filter({ visible: true }),
    ).toHaveAttribute("lang", "fr");
    await expect(panel).toBeHidden();
    await language.tap();
    await expect(page.getByTestId("spa-settings-language-fr")).toBeChecked();
    await expectReadableOptions(panel, LANGUAGE_CODES.length);
  });
});

test("guards a modified name before closing, switching editors or changing language from the rail", async ({
  page,
}) => {
  await page.goto("/en-GB/app/settings?keep=one&keep=two#work");
  const activeShell = page.locator('[data-shell="region"]:visible');
  const name = activeShell.getByTestId("spa-settings-edit-name");
  const appearance = page.getByTestId("spa-settings-edit-appearance");
  const input = activeShell.getByTestId("spa-settings-name-input");
  const close = activeShell.getByTestId("shell-panel-close");
  const avatar = page.getByTestId("spa-account-trigger");
  const dialog = page.getByRole("dialog");
  const keep = dialog.getByTestId("confirm-dialog-cancel");
  const discard = dialog.getByTestId("confirm-dialog-execute");
  const draft = "Draft Only";

  await name.click();
  const saved = await input.inputValue();
  await input.fill(draft);
  await close.click();
  await expect(keep).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(input).toBeFocused();
  await expect(input).toHaveValue(draft);
  await close.click();
  await discard.click();
  await expect(name).toBeFocused();

  await name.click();
  await expect(input).toHaveValue(saved);
  await input.fill(draft);
  await appearance.click();
  await keep.click();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue(draft);
  await appearance.click();
  await discard.click();
  await expect(appearance).toHaveAttribute("aria-expanded", "true");
  await expect(input).toBeHidden();
  await name.click();
  await expect(input).toHaveValue(saved);

  await input.fill(draft);
  async function chooseRailLanguage(code: string) {
    await openAccountMenu(avatar);
    await page.getByTestId("spa-account-language").hover();
    await page.getByTestId(`spa-account-language-${code}`).click();
  }
  await chooseRailLanguage("en-GB");
  await expect(dialog).toBeHidden();
  await expect(input).toHaveValue(draft);
  await chooseRailLanguage("de");
  await expect(keep).toBeFocused();
  await keep.click();
  await expect(avatar).toBeFocused();
  await expect(input).toHaveValue(draft);
  await expect(page).toHaveURL(/\/en-GB\/app\/settings/);

  await page.getByTestId("spa-settings-cancel").click();
  await expect(dialog).toBeHidden();
  await expect(name).toBeFocused();
  await name.click();
  await expect(input).toHaveValue(saved);
  await input.fill(draft);
  await chooseRailLanguage("de");
  await discard.click();
  await expect(page).toHaveURL(/\/de\/app\/settings\?keep=one&keep=two#work$/);
  await expect(name).toBeVisible();
  await expect(input).toBeHidden();
  await name.click();
  await expect(input).toHaveValue(saved);
  await close.click();
  await expect(dialog).toBeHidden();
  await expect(name).toBeFocused();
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

  const firstProject = page.getByTestId("project-list-row").first();
  await expect(firstProject).toBeVisible();
  await page.getByTestId("shell-panel-open").click();
  await firstProject.click();
  await expect(page.getByTestId("project-panel")).toBeVisible();

  // A soft navigation back to the list must not keep the previous Project in
  // the panel: a parallel slot without a match for the URL would.
  await page.getByTestId("destination-projects").click();
  await expect(page.getByTestId("project-panel-empty")).toBeVisible();
});

for (const locale of ["en-GB", "de"]) {
  test(`${locale} Project panel header exposes current contextual names without visible headings`, async ({
    page,
  }) => {
    const first = page
      .locator('[data-testid="project-list-row"][data-scope="hosted"]')
      .first();
    const second = page
      .locator('[data-testid="project-list-row"][data-scope="hosted"]')
      .nth(1);
    await page.goto(`/${locale}/app/projects`);
    await expect(first).toBeVisible();
    await expect(second).toBeVisible();
    const projectIdFromHref = async (row: Locator) =>
      new URL((await row.getAttribute("href")) ?? "", page.url()).pathname
        .split("/")
        .at(-1);
    const firstId = await projectIdFromHref(first);
    const secondId = await projectIdFromHref(second);
    expect(firstId).toBeTruthy();
    expect(secondId).toBeTruthy();
    await first.click();
    await expect(page.locator("[data-project-panel]")).toHaveCount(1);
    if (await page.getByTestId("shell-panel-open").isVisible()) {
      await page.getByTestId("shell-panel-open").click();
    }
    const panel = page
      .locator(`[data-project-panel][data-project-id="${firstId}"]`)
      .filter({ visible: true });
    await expect(panel).toHaveCount(1);
    await expect(panel).toBeVisible();
    const tabs = panel.getByRole("tablist");
    await expect(tabs).toBeVisible();
    const firstName = await tabs.getAttribute("aria-label");
    expect(firstName).toBeTruthy();
    const controls = page.locator('[data-shell-panel="workspace"]');
    await expect(controls).toHaveAccessibleName(/\S/);
    await expect(page.getByTestId("shell-panel-close")).toHaveAccessibleName(
      /\S/,
    );
    await expect
      .poll(async () =>
        (await controls.getAttribute("aria-label"))?.includes(firstName ?? ""),
      )
      .toBe(true);
    expect(
      (
        await page.getByTestId("shell-panel-close").getAttribute("aria-label")
      )?.includes(firstName ?? ""),
    ).toBe(true);
    const firstCloseName = await page
      .getByTestId("shell-panel-close")
      .getAttribute("aria-label");
    const separator = page.getByRole("separator");
    const expand = page.getByTestId("shell-panel-expand");
    await expect(separator).toHaveAccessibleName(/\S/);
    await expect(expand).toHaveAccessibleName(/\S/);
    expect(await separator.getAttribute("aria-label")).not.toBe(
      await expand.getAttribute("aria-label"),
    );
    await expect(tabs).toHaveAccessibleName(firstName ?? "");
    await expect(panel.locator("h3")).toHaveCount(0);
    await expect(page.getByTestId("project-panel-skeleton")).toHaveCount(0);

    await second.click();
    const secondPanel = page
      .locator(`[data-project-panel][data-project-id="${secondId}"]`)
      .filter({ visible: true });
    await expect(secondPanel).toBeVisible();
    const tabName = await secondPanel
      .getByRole("tablist")
      .getAttribute("aria-label");
    expect(tabName).toBeTruthy();
    await expect(page.getByTestId("shell-panel-close")).toHaveAccessibleName(
      /\S/,
    );
    expect(tabName).not.toBe(firstName);
    await expect
      .poll(async () =>
        (await controls.getAttribute("aria-label"))?.includes(tabName ?? ""),
      )
      .toBe(true);
    expect(
      await page.getByTestId("shell-panel-close").getAttribute("aria-label"),
    ).not.toBe(firstCloseName);

    await page.getByTestId("shell-panel-expand").click();
    await expect(page.getByTestId("shell-panel-expand")).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await expect(secondPanel.locator("h3")).toHaveCount(0);
    await expect(
      page.locator("[data-testid='project-panel']:visible"),
    ).toHaveCount(1);
  });
}

test("German and English Project panel controls stay localized and clear with no selection", async ({
  page,
}) => {
  await page.goto("/de/app/projects");
  const panel = page.locator('[data-shell-panel="workspace"]');
  await expect(page.getByTestId("shell-panel-open")).toHaveAccessibleName(/\S/);
  await page.getByTestId("shell-panel-open").click();
  await expect(panel).toBeVisible();
  const germanName = await page
    .getByTestId("shell-panel-close")
    .getAttribute("aria-label");
  expect(germanName).toBeTruthy();
  await page.getByTestId("shell-panel-close").click();

  await page.goto("/en-GB/app/projects");
  await expect(page.getByTestId("shell-panel-open")).toHaveAccessibleName(/\S/);
  await page.getByTestId("shell-panel-open").click();
  const englishName = await page
    .getByTestId("shell-panel-close")
    .getAttribute("aria-label");
  expect(englishName).toBeTruthy();
  expect(englishName).not.toBe(germanName);
  await expect(page.getByTestId("project-panel-empty")).toBeVisible();
});

for (const locale of ["en-GB", "de"]) {
  test(`${locale} Partner Project panel names follow the selected record in expanded mode`, async ({
    page,
    baseURL,
  }) => {
    const date = "2026-03-01T00:00:00.000Z";
    await page.route("**/api/rpc/projects/get", (route) =>
      route.fulfill({
        json: {
          json: {
            id: "partner-project",
            relationship: "partner",
            name: "Partner fixture",
            status: "ready",
            location: "Paris",
            country: "FR",
            startDate: date,
            endDate: date,
            daysLeft: -1,
            archived: false,
            participantCount: 1,
            hostingOrganization: { name: "Host" },
            partnership: {
              id: "assigned-partnership",
              assignedAt: date,
              updatedAt: date,
              claimStatus: null,
            },
          },
          meta: [
            ["date", "startDate"],
            ["date", "endDate"],
            ["date", "partnership", "assignedAt"],
            ["date", "partnership", "updatedAt"],
          ],
        },
      }),
    );
    await page.goto(`/${locale}/app/projects`);
    const open = page.getByTestId("shell-panel-open");
    await expect(open).toBeVisible();
    const neutral = await open.getAttribute("aria-label");
    if (!baseURL) throw new Error("Missing browser base URL");
    await page
      .context()
      .addCookies([{ name: "shell_panel", value: "1:420:0:1", url: baseURL }]);
    await page.goto(`/${locale}/app/projects/partner-project`);
    const panel = page.locator('[data-shell-panel="workspace"]');
    const tabs = panel.getByRole("tablist");
    await expect(tabs).toBeVisible();
    const name = await tabs.getAttribute("aria-label");
    expect(name).toBeTruthy();
    await expect
      .poll(async () =>
        (await panel.getAttribute("aria-label"))?.includes(name ?? ""),
      )
      .toBe(true);
    const close = page.getByTestId("shell-panel-close");
    expect((await close.getAttribute("aria-label"))?.includes(name ?? "")).toBe(
      true,
    );
    expect(await open.getAttribute("aria-label")).not.toBe(neutral);
    await page.getByTestId("shell-panel-expand").click();
    await expect(page.getByTestId("shell-panel-expand")).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await expect(panel.locator("header").getByRole("heading")).toHaveCount(0);
    expect((await close.getAttribute("aria-label"))?.includes(name ?? "")).toBe(
      true,
    );
  });
}

const nonProjectDestinations = [
  { id: "dashboard", path: "/en-GB/app", noOptionalPanes: true },
  { id: "organization", path: "/en-GB/app/organization", noOptionalPanes: false },
  {
    id: "claim-reviews",
    path: "/en-GB/app/claim-reviews",
    noOptionalPanes: false,
  },
  { id: "partners", path: "/en-GB/app/partners", noOptionalPanes: false },
  { id: "settings", path: "/en-GB/app/settings", noOptionalPanes: false },
] as const;

for (const { id, path, noOptionalPanes } of nonProjectDestinations) {
  test(`${id} owns its panes on direct entry, soft navigation, history and reload`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    const rail = page.locator('[data-shell-region="destinations"]');
    // Next.js keeps visited route content hidden for history navigation.
    const context = page
      .locator('[data-shell-region="context"]')
      .filter({ visible: true });
    const work = page.locator('[data-shell-region="work"]');
    const panel = page.locator('[data-shell-region="panel"]');
    const projectPanel = page
      .getByTestId("project-panel")
      .filter({ visible: true });
    const open = page.getByTestId("shell-panel-open");
    const expand = page
      .getByTestId("shell-panel-expand")
      .filter({ visible: true });
    const destination = page.getByTestId(`destination-${id}`);
    const settings = page.getByTestId("spa-account-settings");

    async function expectDestinationPanes() {
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      if (id === "settings") {
        await expect(page.getByTestId("spa-settings-edit-name")).toBeVisible();
        await expect(open.filter({ visible: true })).toBeVisible();
        await expect(context).toHaveCount(0);
      } else {
        await expect(destination).toHaveAttribute("aria-current", "page");
        if (id === "organization") {
          await expect(page.getByTestId("spa-organization")).toBeVisible();
          await expect(
            work.getByTestId("spa-organization-saved-name"),
          ).toBeVisible();
          await expect(work.getByTestId("spa-edit-organization")).toBeEnabled();
          await expect(work.getByTestId("spa-organization-settings")).toHaveCount(
            0,
          );
          await expect(panel).toHaveCount(1);
          await expect(page.locator('[data-shell="workspace"]')).toHaveAttribute(
            "data-panel",
            "closed",
          );
        }
      }
      await expect(context.getByTestId("project-list-row")).toHaveCount(0);
      await expect(projectPanel).toHaveCount(0);
      await expect(work).toBeVisible();
      await expect(panel.filter({ visible: true })).toHaveCount(0);

      if (noOptionalPanes || id === "organization") {
        await expect(context).toHaveCount(0);
        await expect(open).toHaveCount(0);
        if (noOptionalPanes) {
          await expect(panel).toHaveCount(0);
          await expect(
            page.getByRole("separator", { includeHidden: true }),
          ).toHaveCount(0);
        }
        await expect
          .poll(async () => {
            const bounds = await work.boundingBox();
            const sidebar = await rail.boundingBox();
            return (
              !!bounds &&
              !!sidebar &&
              bounds.x === sidebar.x + sidebar.width &&
              bounds.x + bounds.width === page.viewportSize()?.width
            );
          })
          .toBe(true);
      }
    }

    await page.goto(path);
    await expectDestinationPanes();

    await page.getByTestId("destination-projects").click();
    await context.getByTestId("project-list-row").first().click();
    await expect(context).toBeVisible();
    await open.filter({ visible: true }).click();
    await expect(projectPanel).toBeVisible();
    await expand.click();
    await expect(expand).toHaveAttribute("aria-expanded", "true");
    await expect(work).toBeHidden();
    const projectUrl = page.url();

    if (id === "settings") {
      await page.getByTestId("spa-account-trigger").click();
      await settings.click();
    } else {
      await destination.click();
    }
    await expectDestinationPanes();

    await page.goBack();
    await expect(page).toHaveURL(projectUrl);
    await expect(context).toBeVisible();
    await expect(projectPanel).toBeVisible();
    await expect(expand).toHaveAttribute("aria-expanded", "true");
    await expect(work).toBeHidden();

    await page.goForward();
    await expectDestinationPanes();
    await page.reload();
    await expectDestinationPanes();
    if (id === "organization") {
      await work.getByTestId("spa-edit-organization").click();
      await expect(panel.getByTestId("spa-organization-settings")).toBeVisible();
      await expect(work.getByTestId("spa-organization-settings")).toHaveCount(0);
    }
  });
}

test("Settings opener remembers its tab only for the current visit", async ({
  page,
}) => {
  await page.goto("/en-GB/app/settings");
  const open = page.getByTestId("shell-panel-open").filter({ visible: true });
  const panel = page.getByRole("complementary");
  const tabs = panel.getByRole("tablist");
  const name = tabs.getByTestId("spa-settings-tab-name");
  const appearance = tabs.getByTestId("spa-settings-tab-appearance");
  const language = tabs.getByTestId("spa-settings-tab-language");
  const input = page.getByTestId("spa-settings-name-input");
  const dialog = page.getByRole("dialog");
  const close = panel.getByTestId("shell-panel-close");

  await expect(open).toBeVisible();
  await expect(open).toBeEnabled();
  await expect(open).toHaveAccessibleName(/\S/);
  await expect(panel).toBeHidden();
  await open.press("Enter");
  await expect(panel).toHaveAccessibleName(/\S/);
  await expect(tabs).toHaveCount(1);
  await expect(tabs).toHaveAccessibleName(/\S/);
  await expect(tabs.getByRole("tab")).toHaveCount(3);
  await expect(name).toHaveAttribute("aria-selected", "true");
  await expect(input).toBeFocused();
  await input.fill("Unsaved name");
  await input.press("Shift+Tab");
  await expect(name).toBeFocused();
  await name.press("ArrowRight");
  await expect(dialog.getByTestId("confirm-dialog-cancel")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("Unsaved name");
  await expect(name).toHaveAttribute("aria-selected", "true");
  await appearance.click();
  await dialog.getByTestId("confirm-dialog-execute").click();
  await expect(appearance).toHaveAttribute("aria-selected", "true");
  await expect(appearance).toBeFocused();
  await appearance.press("ArrowRight");
  await expect(language).toBeFocused();
  await expect(language).toHaveAttribute("aria-selected", "true");
  await close.press("Enter");
  await expect(panel).toBeHidden();
  await expect(open).toBeFocused();
  await open.press("Enter");
  await expect(language).toHaveAttribute("aria-selected", "true");

  await page.getByTestId("destination-dashboard").click();
  await expect(page).toHaveURL(/\/en-GB\/app$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/en-GB\/app\/settings$/);
  await expect(panel).toBeHidden();
  await open.press("Enter");
  await expect(name).toHaveAttribute("aria-selected", "true");
});

test("a pending language change prevents starting a name draft", async ({
  page,
}) => {
  await page.goto("/en-GB/app/settings");
  await page.getByTestId("spa-settings-edit-language").click();
  const french = page.getByTestId("spa-settings-language-fr");
  const nameTab = page.getByTestId("spa-settings-tab-name");
  const editName = page.getByTestId("spa-settings-edit-name");
  const routeRequested = Promise.withResolvers<void>();
  const releaseRoute = Promise.withResolvers<void>();
  await page.route(
    (url) => url.pathname === "/fr/app/settings",
    async (route) => {
      routeRequested.resolve();
      await releaseRoute.promise;
      await route.continue();
    },
  );

  try {
    await french.click();
    await routeRequested.promise;
    await expect(french).toBeDisabled();
    await expect(nameTab).toBeDisabled();
    await expect(editName).toBeDisabled();
  } finally {
    releaseRoute.resolve();
  }

  await expect(page).toHaveURL(/\/fr\/app\/settings$/);
  await expect(
    page.getByTestId("spa-settings-saved-language").filter({ visible: true }),
  ).toHaveAttribute("lang", "fr");
  await expect(editName.filter({ visible: true })).toBeEnabled();
});

test("Settings starts with an overview and leaves the Project panel preferences intact", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/en-GB/app/projects");
  await page.getByTestId("project-list-row").first().click();
  const open = page.getByTestId("shell-panel-open");
  const panel = page.getByRole("complementary");
  const expand = panel.getByTestId("shell-panel-expand");
  const close = panel.getByTestId("shell-panel-close");
  if (await open.isVisible()) await open.click();
  await expect(page.getByTestId("project-panel")).toBeVisible();
  const projectUrl = page.url();
  const workspaceWidth = (await panel.boundingBox())!.width;
  await expand.click();
  await expect(expand).toHaveAttribute("aria-expanded", "true");

  const avatar = page.getByTestId("spa-account-trigger");
  await avatar.click();
  await page.getByTestId("spa-account-settings").click();
  const name = page.getByTestId("spa-settings-edit-name");
  const appearance = page.getByTestId("spa-settings-edit-appearance");
  await expect(name).toBeVisible();
  await expect(panel).toBeHidden();
  await expect(page.getByTestId("project-panel")).toHaveCount(0);
  await expect(open.filter({ visible: true })).toBeVisible();

  await appearance.press("Enter");
  await expect(appearance).toHaveAttribute("aria-expanded", "true");
  await expect(panel).toBeFocused();
  await expect
    .poll(async () => (await panel.boundingBox())!.width)
    .toBe(workspaceWidth);
  const edge = panel.getByRole("separator");
  await edge.press("ArrowLeft");
  await expect
    .poll(async () => (await panel.boundingBox())!.width)
    .toBeGreaterThan(workspaceWidth);
  await name.click();
  await expect(name).toHaveAttribute("aria-expanded", "true");
  await expect(appearance).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByTestId("spa-settings-name-input")).toBeFocused();
  await expand.click();
  await expect(appearance).toBeHidden();
  await expect.poll(async () => (await panel.boundingBox())!.width).toBe(1536);
  const languageTab = panel.getByTestId("spa-settings-tab-language");
  await languageTab.click();
  await expect(languageTab).toHaveAttribute("aria-selected", "true");
  await expand.click();
  await expect(appearance).toBeVisible();
  await close.click();
  await expect(panel).toBeHidden();
  await expect(appearance).toBeFocused();
  await expect(page.getByRole("dialog")).toBeHidden();

  await page.goBack();
  await expect(page).toHaveURL(projectUrl);
  await expect(page.getByTestId("project-panel")).toBeVisible();
  await expect(expand).toHaveAttribute("aria-expanded", "true");
  await expand.click();
  await expect
    .poll(async () => (await panel.boundingBox())!.width)
    .toBe(workspaceWidth);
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
    await openAccountMenu(avatar);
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

  test("validates and saves the name, retains a failed edit, and refreshes the shell identity", async ({
    page,
  }) => {
    await signIn(page, partnerOnly.email, partnerOnly.password);
    await page.goto("/fr/app/settings");
    let requests = 0;
    let rejectFirst!: () => void;
    const rejecting = new Promise<void>((resolve) => {
      rejectFirst = resolve;
    });
    await page.route("**/api/rpc/authentication/updateUser", async (route) => {
      requests += 1;
      if (requests === 1) {
        await rejecting;
        await route.fulfill({ status: 500, json: {} });
      } else {
        await route.continue();
      }
    });

    await page.getByTestId("spa-settings-edit-name").click();
    const input = page.getByTestId("spa-settings-name-input");
    const email = page.getByTestId("spa-settings-email-input");
    const save = page.getByTestId("spa-settings-save");
    const saved = page.getByTestId("spa-settings-saved-name");
    const avatar = page.getByTestId("spa-account-trigger");
    const originalName = await input.inputValue();
    await expect(save).toBeDisabled();
    await expect(email).toHaveAttribute("readonly", "");
    await expect(email).toHaveValue(partnerOnly.email);
    await input.fill(" x ");
    await save.click();
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByTestId("spa-settings-name-validation")).toBeVisible();
    expect(requests).toBe(0);

    await input.fill("  Draft Display  ");
    await save.click();
    try {
      await expect(save).toBeDisabled();
      await expect(input).toHaveAttribute("readonly", "");
      await expect(page.getByTestId("shell-panel-close")).toBeDisabled();
      const appearanceTab = page.getByTestId("spa-settings-tab-appearance");
      await expect(appearanceTab).toBeDisabled();
      await appearanceTab.press("Enter");
      await expect(page.getByTestId("spa-settings-tab-name")).toHaveAttribute(
        "aria-selected",
        "true",
      );
      await input.press("Enter");
      await expect.poll(() => requests).toBe(1);
      await expectUserData(saved, originalName);
      await avatar.click();
      await expectUserData(page.getByTestId("spa-account-name"), originalName);
      await page.getByTestId("spa-account-language").hover();
      await page.getByTestId("spa-account-language-de").click();
      await expect(page).toHaveURL(/\/fr\/app\/settings$/);
      await expect(page.getByRole("dialog")).toBeHidden();
      await expect(input).toHaveValue("  Draft Display  ");
    } finally {
      rejectFirst();
    }
    await expect(page.getByTestId("spa-settings-name-error")).toBeVisible();
    await expect(input).toHaveValue("  Draft Display  ");
    await save.click();
    await expectUserData(saved, "Draft Display");
    await expect(input).toHaveValue("Draft Display");
    await expect(save).toBeDisabled();
    await expect(page.getByTestId("spa-notification")).toHaveAttribute(
      "data-type",
      "success",
    );
    await expectUserData(avatar, "DD");
    await avatar.click();
    await expectUserData(page.getByTestId("spa-account-name"), "Draft Display");
    await page.keyboard.press("Escape");
    await page.getByTestId("shell-panel-close").click();
    await expect(page.getByRole("dialog")).toBeHidden();
    expect(requests).toBe(2);
    await page.reload();
    await expectUserData(saved, "Draft Display");
    await expectUserData(avatar, "DD");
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

    await openAccountMenu(avatar);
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
    await expect(page).toHaveURL(/\/de\/?$/, { timeout: 30_000 });
    expect(requests).toBe(2);
    await page.goto("/de/app");
    await expect(page).toHaveURL(/\/login(?:\?|$)/);
  });

  test("keeps the Dashboard, Projects, and Claim Reviews for an empty Organization", async ({
    page,
  }) => {
    await signIn(page, partnerOnly.email, partnerOnly.password);
    await page.goto("/en-GB/app");

    await expect(page.getByTestId("destination-dashboard")).toBeVisible();
    await expect(page.getByTestId("destination-projects")).toBeVisible();
    for (const stat of [
      "hosted-total",
      "hosted-open",
      "hosted-ready",
      "partner-total",
      "partner-open",
      "claims-to-review",
    ])
      await expect(page.getByTestId(`spa-stat-${stat}`)).toHaveAttribute(
        "data-value",
        "0",
      );

    const verifyDevValidation = await trackNextDevValidation(
      new URL("/en-GB/app/claim-reviews", page.url()),
    );
    await page.getByTestId("destination-claim-reviews").click();
    await expect(page).toHaveURL(/\/en-GB\/app\/claim-reviews$/);
    await expect(page.getByTestId("claim-reviews-index")).toBeVisible();
    await verifyDevValidation?.();

    await page.goto("/en-GB/app/claim-reviews");
    await expect(page.getByTestId("claim-reviews-index")).toBeVisible();

    const oldRoute = await page.goto("/en-GB/app/claims");
    expect(oldRoute?.status()).toBe(404);
    await expect(page).toHaveURL(/\/en-GB\/app\/claims$/);
  });
});

test.describe("Claim Reviews queue access", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("coordinators need a Hosted assignment for Claim Reviews", async ({
    page,
  }) => {
    const fixture = new PartnersWorkspaceFixture();
    try {
      await fixture.setup(ORGANIZATION_ROLES.ProjectCoordinator);
      const project = await fixture.addProject("Hosted Project");
      await fixture.signIn(page);
      await page.goto("/en-GB/app");
      await expect(page.getByTestId("dashboard-denied")).toBeVisible();
      await expect(page.getByTestId("spa-dashboard")).toHaveCount(0);
      await expect(page.getByTestId("destination-claim-reviews")).toHaveCount(0);
      await page.goto("/en-GB/app/claim-reviews");
      await expect(page.getByTestId("destination-organization")).toBeVisible();
      await expect(page.getByTestId("destination-claim-reviews")).toHaveCount(0);
      await expect(page.getByTestId("claim-reviews-index")).toHaveCount(0);
      await expect(page.getByTestId("claim-reviews-denied")).toBeVisible();
      await expect(page.getByTestId("shell-panel-open")).toHaveCount(0);

      const externalHost = await fixture.addOrganization("External Host");
      const partnerProject = await fixture.addProject("Partner Project", {
        organizationId: externalHost.id,
      });
      const partnershipId = randomUUID();
      await db.insert(projectPartnerOrganizationsTable).values({
        id: partnershipId,
        projectId: partnerProject.id,
        organizationId: fixture.hostId,
      });
      await db.insert(partnerCoordinatorAssignmentsTable).values({
        partnershipId,
        userId: fixture.userId,
      });

      await page.goto("/en-GB/app");
      await expect(page.getByTestId("spa-stat-partner-total")).toHaveAttribute(
        "data-value",
        "1",
      );
      await expect(page.getByTestId("spa-stat-hosted-total")).toHaveCount(0);
      await expect(page.getByTestId("spa-stat-claims-to-review")).toHaveCount(0);
      await expect(page.getByTestId("spa-tabs")).toHaveCount(0);
      await expect(page.getByTestId("destination-claim-reviews")).toHaveCount(0);
      await page.goto("/en-GB/app/claim-reviews");
      await expect(page.getByTestId("destination-projects")).toBeVisible();
      await expect(page.getByTestId("destination-claim-reviews")).toHaveCount(0);
      await expect(page.getByTestId("claim-reviews-index")).toHaveCount(0);
      await expect(page.getByTestId("claim-reviews-denied")).toBeVisible();

      await fixture.assignCoordinator(project.id);
      await page.reload();
      await expect(page.getByTestId("destination-projects")).toBeVisible();
      await expect(page.getByTestId("destination-claim-reviews")).toBeVisible();
      await expect(page.getByTestId("claim-reviews-index")).toBeVisible();
    } finally {
      await fixture.teardown();
    }
  });

  test("Participant-only Memberships have no Claim Reviews destination", async ({
    page,
  }) => {
    const fixture = new PartnersWorkspaceFixture();
    try {
      await fixture.setup(ORGANIZATION_ROLES.Participant);
      await fixture.addProject("Restricted Hosted Project");
      await fixture.signIn(page);
      await page.goto("/en-GB/app");
      await expect(page.getByTestId("dashboard-denied")).toBeVisible();
      await expect(page.getByTestId("spa-dashboard")).toHaveCount(0);
      await page.goto("/en-GB/app/claim-reviews");
      await expect(page.getByTestId("destination-organization")).toBeVisible();
      await expect(page.getByTestId("destination-claim-reviews")).toHaveCount(0);
      await expect(page.getByTestId("claim-reviews-index")).toHaveCount(0);
      await expect(page.getByTestId("claim-reviews-denied")).toBeVisible();
      await expect(page.getByTestId("shell-panel-open")).toHaveCount(0);
    } finally {
      await fixture.teardown();
    }
  });
});

test("workspace panes restore their own sizes and visibility", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/en-GB/app/projects");
  await page.getByTestId("shell-panel-open").click();
  const panel = page.locator('[data-shell-region="panel"]');
  const edge = panel.getByRole("separator");
  await edge.press("ArrowLeft");
  const projectWidth = (await panel.boundingBox())!.width;
  await page.getByTestId("shell-panel-expand").click();
  await page.getByTestId("destination-claim-reviews").click();
  const context = page.locator('[data-shell-region="context"]:visible');
  await expect(context).toBeVisible();
  await expect(context.getByRole("heading")).toBeVisible();
  await expect(page.getByTestId("shell-panel-open")).toBeVisible();
  await page.getByTestId("shell-panel-open").click();
  await expect(page.getByTestId("claim-reviews-panel-empty")).toBeVisible();
  const claimLabel = await panel.getAttribute("aria-label");
  const claimClose = await page
    .getByTestId("shell-panel-close")
    .getAttribute("aria-label");
  await expect(panel.locator("header").getByRole("heading")).toHaveCount(0);
  await edge.press("ArrowLeft");
  await edge.press("ArrowLeft");
  const claimWidth = (await panel.boundingBox())!.width;
  expect(claimWidth).toBeGreaterThan(projectWidth);
  await page.getByTestId("destination-partners").click();
  await expect(page.getByTestId("shell-panel-open")).toBeVisible();
  await expect(page.getByTestId("partners-search")).toBeVisible();
  await page.getByTestId("shell-panel-open").click();
  await expect(page.getByTestId("partners-invite-toggle")).toBeVisible();
  expect(await panel.getAttribute("aria-label")).not.toBe(claimLabel);
  expect(
    await page.getByTestId("shell-panel-close").getAttribute("aria-label"),
  ).not.toBe(claimClose);
  await edge.press("ArrowLeft");
  await edge.press("ArrowLeft");
  await edge.press("ArrowLeft");
  await expect(panel).toHaveCSS("width", "480px");
  await page.getByTestId("shell-panel-expand").click();
  await page.getByTestId("destination-claim-reviews").click();
  await expect(page.getByTestId("claim-reviews-panel-empty")).toBeVisible();
  await expect
    .poll(async () => (await panel.boundingBox())!.width)
    .toBe(claimWidth);
  await page.setViewportSize({ width: 800, height: 900 });
  await page.reload();
  await expect(page.getByTestId("claim-reviews-panel-empty")).toBeVisible();
  await page.setViewportSize({ width: 1600, height: 900 });
  await expect
    .poll(async () => (await panel.boundingBox())!.width)
    .toBe(claimWidth);
  await page.getByTestId("destination-projects").click();
  await expect(page.getByTestId("shell-panel-expand")).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await page.getByTestId("shell-panel-expand").click();
  await expect
    .poll(async () => (await panel.boundingBox())!.width)
    .toBe(projectWidth);
  await page.getByTestId("destination-partners").click();
  await expect(page.getByTestId("partners-invite-toggle")).toBeVisible();
  const expandPartners = page.getByTestId("shell-panel-expand");
  await expect(expandPartners).toHaveAttribute("aria-expanded", "true");
  await expandPartners.click();
  await expect(panel).toHaveCSS("width", "480px");
  await page.getByTestId("shell-panel-close").click();
  await page.reload();
  await expect(page.getByTestId("shell-panel-open")).toBeVisible();
  await expect(panel).toBeHidden();
  await page.goto("/de/app/claim-reviews");
  await expect(page.getByTestId("claim-reviews-panel-empty")).toBeVisible();
  await expect(
    page.locator('[data-shell-region="context"]:visible').getByRole("heading"),
  ).toBeVisible();
});

// Seek the actual transition instead of racing a 200 ms window on a busy runner.
async function panelFrame(trigger: Locator) {
  return trigger.evaluate(async (button) => {
    const region = (name: string) =>
      document.querySelector<HTMLElement>(`[data-shell-region="${name}"]`)!;
    const panel = region("panel");
    const started = new Promise<void>((resolve) => {
      function onTransition(event: TransitionEvent) {
        if (event.target !== panel) return;
        panel.removeEventListener("transitionrun", onTransition);
        resolve();
      }
      panel.addEventListener("transitionrun", onTransition);
    });
    (button as HTMLElement).click();
    await started;
    const animations = panel.getAnimations();
    for (const animation of animations) {
      animation.pause();
      const endTime = animation.effect?.getComputedTiming().endTime;
      if (typeof endTime !== "number") {
        throw new Error("Expected a time-based panel transition");
      }
      animation.currentTime = endTime / 3;
    }
    const { left, right, width } = panel.getBoundingClientRect();
    return {
      left,
      right,
      width,
      workRight: region("work").getBoundingClientRect().right,
      contextRight: region("context")?.getBoundingClientRect().right,
      railRight: region("destinations").getBoundingClientRect().right,
    };
  });
}

for (const destination of ["projects", "claim-reviews", "partners", "settings"]) {
  test(`${destination} panel moves within the remaining work area and reverses`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.goto(`/en-GB/app/${destination}`);
    const panel = page.locator('[data-shell-region="panel"]');
    const open = page.getByTestId("shell-panel-open");
    const expand = page.getByTestId("shell-panel-expand");
    const close = page.getByTestId("shell-panel-close");
    const edge = panel.getByRole("separator");
    const settings = destination === "settings";
    const work = settings
      ? page.locator("[data-settings-overview]")
      : page.getByRole("main");
    await expect(open).toBeEnabled();
    const start = (await work.boundingBox())!.x;
    const finish = () =>
      panel.evaluate((node) =>
        node.getAnimations().forEach((animation) => animation.finish()),
      );
    async function intermediate(trigger: Locator, min: number, max: number) {
      const frame = await panelFrame(trigger);
      expect(frame.width).toBeGreaterThan(min);
      expect(frame.width).toBeLessThan(max);
      expect(frame.right).toBe(1600);
      expect(frame.railRight).toBe(64);
      expect(frame.contextRight ?? frame.railRight).toBe(start);
      if (!settings) expect(frame.workRight).toBe(frame.left);
    }
    await open.click({ trial: true });
    expect(
      await panel.evaluate((node) => node.getBoundingClientRect().right),
    ).toBe(1600);
    await intermediate(open, 0, 420);
    if (!settings) await expect(panel).toBeFocused();
    await finish();
    await expect(panel).toHaveCSS("width", "420px");
    await edge.press("ArrowLeft");
    await expect(edge).toBeFocused();
    const grip = (await edge.boundingBox())!;
    await page.mouse.move(grip.x + grip.width / 2, grip.y + 20);
    await page.mouse.down();
    await page.mouse.move(grip.x + grip.width / 2 - 30, grip.y + 20);
    expect((await panel.boundingBox())!.width).toBe(470);
    await page.mouse.up();
    await intermediate(expand, 470, 1600 - start);
    await finish();
    await expect(work).toBeHidden();
    expect((await panel.boundingBox())!.x).toBe(start);
    await intermediate(expand, 470, 1600 - start);
    await finish();
    await expect(panel).toHaveCSS("width", "470px");
    await intermediate(close, 0, 470);
    await expect(open).toBeFocused();
    await close.evaluate((button) => (button as HTMLElement).focus());
    await expect(open).toBeFocused();
    await open.press("Enter");
    await expect(panel).toHaveCSS("width", "470px");
    await page.setViewportSize({ width: 390, height: 800 });
    await expect(panel).toBeInViewport({ ratio: 1 });
    await expect(panel).toHaveCSS("width", "326px");
    await expect(expand).toBeHidden();
    await expect(edge).toBeHidden();
    const phone = await panelFrame(close);
    expect(phone.width).toBeCloseTo(326);
    expect(phone.left).toBeGreaterThan(64);
    expect(phone.left).toBeLessThan(390);
    await finish();
    await expect(open).toBeFocused();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open.press("Enter");
    await expect(panel).toBeVisible();
    expect(await panel.evaluate((node) => node.getAnimations().length)).toBe(0);
    await page.setViewportSize({ width: 1600, height: 900 });
    await expect(panel).toHaveCSS("width", "470px");
    await expand.press("Enter");
    expect((await panel.boundingBox())!.x).toBe(start);
    await close.press("Enter");
    await expect(open).toBeFocused();
    await expect(panel).toBeHidden();
  });
}

test("workspace panels use their own width and visibility before hydration", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/en-GB/app/projects");
  await page.getByTestId("shell-panel-open").click();
  await page.getByTestId("shell-panel-expand").click();
  await page.getByTestId("destination-claim-reviews").click();
  await page.getByTestId("shell-panel-open").click();
  await page.getByRole("separator").press("ArrowLeft");
  // Leave the streamed HTML and its reveal scripts intact, but hold React back.
  await page.route("**/_next/static/**/*.js*", (route) => route.abort());
  await page.reload();
  const panel = page.locator('[data-shell-region="panel"]');
  await expect(page.getByTestId("claim-reviews-panel-empty")).toBeVisible();
  expect((await panel.boundingBox())!.width).toBe(440);
  await page.goto("/en-GB/app/partners");
  await expect(page.getByTestId("shell-panel-open")).toBeVisible();
  await expect(panel).toBeHidden();
});

test("workspace panel preferences render on direct loads without JavaScript", async ({
  browser,
  page,
  baseURL,
}) => {
  const context = await browser.newContext({
    storageState: await page.context().storageState(),
    javaScriptEnabled: false,
    viewport: { width: 1600, height: 900 },
  });
  try {
    await context.addCookies([
      { name: "shell_panel", value: "1:680:1:1", url: baseURL! },
      { name: "shell_panel_claim-reviews", value: "0:420:0:1", url: baseURL! },
      { name: "shell_panel_partners", value: "1:500:0:1", url: baseURL! },
    ]);
    const direct = await context.newPage();
    for (const [destination, open, expanded, width] of [
      ["projects", "open", "true", "680px"],
      ["claim-reviews", "closed", "false", "420px"],
      ["partners", "open", "false", "500px"],
    ]) {
      await direct.goto(`/en-GB/app/${destination}`);
      const root = direct.locator('[data-shell="workspace"]');
      await expect(root).toHaveAttribute("data-panel", open);
      await expect(root).toHaveAttribute("data-panel-expanded", expanded);
      await expect(root).toHaveCSS("--panel-width", width);
    }
  } finally {
    await context.close();
  }
});

test("a resize gesture cannot change a successor workspace", async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.context().addCookies([
    { name: "shell_panel", value: "1:460:0:1", url: baseURL! },
    { name: "shell_panel_claim-reviews", value: "1:520:0:1", url: baseURL! },
  ]);
  await page.goto("/en-GB/app/projects");
  const panel = page.locator('[data-shell-region="panel"]');
  const edge = panel.getByRole("separator");
  await expect(edge).toBeVisible();
  const box = (await edge.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 30, box.y + box.height / 2);
  await expect(edge).toHaveAttribute("aria-valuenow", "490");
  await page
    .getByTestId("destination-claim-reviews")
    .evaluate((link: HTMLElement) => link.click());
  await expect(page.getByTestId("claim-reviews-panel-empty")).toBeVisible();
  await expect(panel).toHaveCSS("width", "520px");
  await page.mouse.move(box.x - 90, box.y + box.height / 2);
  await page.mouse.up();
  await expect(panel).toHaveCSS("width", "520px");
  expect(
    (await page.context().cookies()).find(
      (cookie) => cookie.name === "shell_panel_claim-reviews",
    )?.value,
  ).toBe("1:520:0:1");
  await page.reload();
  await expect(page.getByTestId("claim-reviews-panel-empty")).toBeVisible();
  await expect(panel).toHaveCSS("width", "520px");
  const successorEdge = panel.getByRole("separator");
  const successorBox = (await successorEdge.boundingBox())!;
  const x = successorBox.x + successorBox.width / 2;
  const y = successorBox.y + successorBox.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 20, y);
  await page.mouse.up();
  await expect
    .poll(
      async () =>
        (await page.context().cookies()).find(
          (cookie) => cookie.name === "shell_panel_claim-reviews",
        )?.value,
    )
    .toBe("1%3A540%3A0%3A1");
  await page.reload();
  await expect(page.getByTestId("claim-reviews-panel-empty")).toBeVisible();
  await expect(panel).toHaveCSS("width", "540px");
});
