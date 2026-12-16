import { SHELL_PANEL_DEFAULT_WIDTH } from "@/lib/ui-preferences/definitions";

import { expect, test } from "./fixtures/artifact-privacy";

test("Settings width is visit-local and does not inherit or change Project width", async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  if (!baseURL) throw new Error("Missing browser base URL");
  await page
    .context()
    .addCookies([{ name: "shell_panel", value: "1:520:0:1", url: baseURL }]);
  await page.goto("/en-GB/app/projects");
  const projectEdge = page
    .locator('[data-shell-panel="workspace"]')
    .getByRole("separator");
  await expect(projectEdge).toHaveAttribute("aria-valuenow", "520");
  const settings = page.locator('[data-shell="settings"]:visible');
  const panel = settings.getByRole("complementary");
  const edge = panel.getByRole("separator");
  await page.getByTestId("spa-account-trigger").click();
  await page.getByTestId("spa-account-settings").click();
  await page.getByTestId("spa-settings-edit-appearance").click();
  await expect(edge).toHaveAttribute(
    "aria-valuenow",
    String(SHELL_PANEL_DEFAULT_WIDTH),
  );
  await expect
    .poll(async () => (await panel.boundingBox())?.width)
    .toBe(SHELL_PANEL_DEFAULT_WIDTH);
  await edge.press("ArrowLeft");
  await expect(edge).not.toHaveAttribute(
    "aria-valuenow",
    String(SHELL_PANEL_DEFAULT_WIDTH),
  );
  await panel.getByTestId("shell-panel-close").click();
  await settings.getByTestId("shell-panel-open").click();
  await expect(edge).not.toHaveAttribute(
    "aria-valuenow",
    String(SHELL_PANEL_DEFAULT_WIDTH),
  );
  await page.getByTestId("destination-projects").click();
  await expect(projectEdge).toHaveAttribute("aria-valuenow", "520");
  await page.getByTestId("spa-account-trigger").click();
  await page.getByTestId("spa-account-settings").click();
  await page.getByTestId("spa-settings-edit-appearance").click();
  await expect(edge).toHaveAttribute(
    "aria-valuenow",
    String(SHELL_PANEL_DEFAULT_WIDTH),
  );
});
