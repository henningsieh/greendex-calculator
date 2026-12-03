import { THEMES } from "@/lib/themes";

import { expect, test } from "./fixtures/artifact-privacy";

test("chooses a palette, remembers it, and follows the device when requested", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/en-GB/user-settings");
  await expect(page.getByTestId("settings-panel-heading")).toBeVisible();
  const appearance = page
    .getByRole("tab")
    .and(page.getByTestId("settings-tab-appearance"));
  await expect(appearance).toHaveCount(1);
  await appearance.click();
  await expect(page.getByTestId("settings-panel-heading")).toBeVisible();

  const root = page.locator("html");
  const system = page.getByTestId("theme-choice-system");
  const group = page.getByRole("radiogroup");
  await expect(group.getByRole("radio")).toHaveCount(THEMES.length + 1);
  await expect(system).toBeChecked();
  await expect(root).toHaveClass(/\btheme-erasmus-light\b/);

  await system.focus();
  await page.keyboard.press("ArrowDown");
  await expect(
    page.getByTestId("theme-choice-theme-erasmus-light"),
  ).toBeChecked();

  for (const { value } of THEMES) {
    await group.locator(`[data-theme-preview="${value}"]`).click();
    await expect(page.getByTestId(`theme-choice-${value}`)).toBeChecked();
    await expect(root).toHaveClass(new RegExp(`\\b${value}\\b`));
  }

  await page.reload();
  await expect(appearance).toHaveCount(1);
  await appearance.click();
  await expect(appearance).toHaveCount(1);
  await expect(
    page.getByTestId("theme-choice-theme-erasmus-violet"),
  ).toBeChecked();
  await expect(root).toHaveClass(/\btheme-erasmus-violet\b/);

  await system.click();
  await expect(system).toBeChecked();
  await expect(root).toHaveClass(/\btheme-erasmus-light\b/);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(root).toHaveClass(/\btheme-erasmus-dark\b/);
  await expect(system).toBeChecked();
});

test("remembers the shortcut opt-out on a narrow translated screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await page.goto("/de/user-settings");
  await expect(page.getByTestId("settings-panel-heading")).toBeHidden();
  await page.getByTestId("settings-tab-appearance").click();
  await expect(page.getByTestId("settings-panel-heading")).toBeHidden();
  const root = page.locator("html");
  const shortcut = page.getByRole("switch");
  await expect(shortcut).toBeChecked();
  await expect(root).toHaveClass(/\btheme-erasmus-light\b/);

  await shortcut.click();
  await expect(shortcut).not.toBeChecked();
  await page.reload();
  await page.getByTestId("settings-tab-appearance").click();
  await expect(shortcut).not.toBeChecked();
  await page.keyboard.press("d");
  await expect(root).toHaveClass(/\btheme-erasmus-light\b/);

  await shortcut.focus();
  await page.keyboard.press("Space");
  await expect(shortcut).toBeChecked();
  await page.keyboard.press("d");
  await expect(root).toHaveClass(/\btheme-erasmus-dark\b/);
  await expect(page.getByTestId("theme-choice-theme-erasmus-dark")).toBeChecked();

  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    )
    .toBe(true);
});
