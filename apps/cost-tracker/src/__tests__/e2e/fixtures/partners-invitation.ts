import type { Page } from "@playwright/test";

import { expect } from "./artifact-privacy";

export const panel = (page: Page) => page.locator('[data-shell-region="panel"]');

export async function openPanel(page: Page) {
  const opener = page.getByTestId("shell-panel-open").filter({ visible: true });
  await expect(
    opener.or(panel(page).filter({ visible: true })).first(),
  ).toBeVisible();
  if (await opener.isVisible()) await opener.click();
  await expect(panel(page)).toBeVisible();
}

export async function showInvitationForm(page: Page) {
  await openPanel(page);
  const toggle = page.getByTestId("partners-invite-toggle");
  await expect(toggle).toBeVisible();
  if ((await toggle.getAttribute("aria-expanded")) === "false")
    await toggle.click();
  await expect(page.getByTestId("invite-email")).toBeVisible();
}

export async function fillInvitation(
  page: Page,
  { projectId, email }: { projectId: string; email: string },
) {
  await page.getByTestId("invite-project").click();
  await page.getByTestId(`invite-project-${projectId}`).click();
  await page.getByTestId("invite-email").fill(email);
}

export async function copyFreshInvitation(page: Page) {
  const fresh = page.getByTestId("fresh-invitation");
  const field = fresh.locator("input");
  await expect
    .poll(() =>
      field.evaluate((input: HTMLInputElement) => {
        const url = URL.canParse(input.value) ? new URL(input.value) : null;
        return (
          input.readOnly &&
          url !== null &&
          /\/setup-links\/[^/]+$/.test(url.pathname) &&
          !!url.searchParams.get("secret")
        );
      }),
    )
    .toBe(true);

  await fresh.getByRole("button").click();
  let url = "";
  await expect
    .poll(async () => {
      url = await field.evaluate(async (input: HTMLInputElement) => {
        const copied = await navigator.clipboard.readText();
        return copied === input.value ? copied : "";
      });
      return !!url;
    })
    .toBe(true);

  const id = URL.canParse(url) ? new URL(url).pathname.split("/").at(-1) : null;
  if (!id) throw new Error("Copied setup link has no invitation ID");
  return { id, url };
}
