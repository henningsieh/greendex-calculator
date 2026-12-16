import { SHELL_PANEL_DEFAULT_WIDTH } from "@/lib/ui-preferences/definitions";

import { expect, test } from "./fixtures/artifact-privacy";

test("Settings width is visit-local and does not inherit or change Project width", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/en-GB/app/projects");
  const panel = page.getByRole("complementary");
  const opener = page.getByTestId("shell-panel-open");
  if (await opener.isVisible()) await opener.click();
  const expand = panel.getByTestId("shell-panel-expand");
  if ((await expand.getAttribute("aria-expanded")) === "true")
    await expand.click();
  const edge = panel.getByRole("separator");
  await edge.focus();
  for (let i = 0; i < 30; i++) await edge.press("ArrowRight");
  await edge.press("ArrowLeft");
  const projectWidth = await edge.getAttribute("aria-valuenow");
  expect(Number(projectWidth)).not.toBe(SHELL_PANEL_DEFAULT_WIDTH);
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
  await opener.filter({ visible: true }).click();
  await expect(edge).not.toHaveAttribute(
    "aria-valuenow",
    String(SHELL_PANEL_DEFAULT_WIDTH),
  );
  await page.getByTestId("destination-projects").click();
  await expect(edge).toHaveAttribute("aria-valuenow", projectWidth!);
  await page.getByTestId("spa-account-trigger").click();
  await page.getByTestId("spa-account-settings").click();
  await page.getByTestId("spa-settings-edit-appearance").click();
  await expect(edge).toHaveAttribute(
    "aria-valuenow",
    String(SHELL_PANEL_DEFAULT_WIDTH),
  );
});
