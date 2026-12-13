import { expect, test } from "@playwright/test";

test("the register and shortcuts have independent controls while the list loads", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1550, height: 940 });
  await page.goto("/app/projects");
  const register = page.getByTestId("projects-index");
  await expect(register.getByRole("table")).toBeVisible();
  const shortcut = page.getByTestId("project-list-row").first();
  await expect(shortcut.locator("[data-country] svg")).toBeVisible();
  const original = await shortcut.getAttribute("href");
  let resume!: () => void;
  const gate = new Promise<void>((resolve) => {
    resume = resolve;
  });
  await page.route("**/api/rpc/projects/listHosted", async (route) => {
    await gate;
    await route.continue();
  });
  try {
    const headers = register.getByRole("columnheader");
    await expect(headers).toHaveCount(7);
    for (const [index, field] of [
      "name",
      "location",
      "country",
      "startDate",
      "endDate",
      "status",
    ].entries()) {
      await expect(
        headers.nth(index).getByTestId("register-sort-" + field),
      ).toBeVisible();
    }
    await expect(headers.last().getByRole("button")).toHaveCount(0);
    await expect(headers.nth(5)).toHaveAttribute("aria-sort", "ascending");
    const location = register.getByTestId("register-sort-location");
    await location.click();
    await expect(location).toHaveAttribute("data-priority", "3");
    await expect(location).toHaveAttribute("data-direction", "asc");
    await location.press("Enter");
    await expect(location).toHaveAttribute("data-direction", "desc");
    await expect(location).toBeFocused();
    await register.getByTestId("register-sort").click();
    await expect(
      register.getByTestId("project-sort-rule-location"),
    ).toBeVisible();
    await register.getByTestId("project-sort-reset").click();
    const reset = register.getByTestId("project-sort-reset");
    await expect(reset).toBeDisabled();
    await register.getByTestId("project-sort-direction-status").click();
    await expect(reset).toBeEnabled();
    await reset.click();
    await expect(reset).toBeDisabled();
    await register.getByTestId("project-sort-add-country").click();
    await register.getByTestId("project-sort-up-country").click();
    await register.getByTestId("project-sort-direction-country").click();
    await expect
      .poll(() => new URL(page.url()).searchParams.get("order"))
      .toBe(
        JSON.stringify([
          { field: "status", direction: "asc" },
          { field: "country", direction: "desc" },
          { field: "startDate", direction: "asc" },
        ]),
      );
    await expect(shortcut).toHaveAttribute("href", original ?? "");
    await register.getByTestId("register-filters").click();
    const clear = register.getByTestId("register-clear");
    await expect(clear).toBeDisabled();
    const date = register.getByTestId("dateFrom");
    await date.fill("01/01/2024");
    await date.press("Enter");
    await expect(clear).toBeEnabled();
    await register.getByTestId("dateFrom-trigger").click();
    const calendar = page.getByRole("grid");
    await expect(calendar.locator("[data-selected]")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect
      .poll(() => new URL(page.url()).searchParams.get("dateFrom"))
      .toBe("2024-01-01");
    await register.getByTestId("register-search").fill("xxyyzz");
    await expect(page.getByTestId("project-list-search")).toHaveValue("");
    await clear.click();
    await expect(clear).toBeDisabled();
  } finally {
    resume();
  }
  await expect(
    register.getByRole("table").locator("tbody tr").first(),
  ).toBeVisible();
  await expect(register.getByTestId("register-search")).toHaveValue("");
  await expect(register.getByTestId("dateFrom")).toHaveValue("");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(register.getByRole("table")).toBeHidden();
  const card = register.locator("li[data-project-id]").first();
  await expect(card).toBeVisible();
  await card.locator('a[href$="/participants"]').click();
  await expect(page).toHaveURL(/\/app\/projects\/[^/]+\/participants$/);
  await expect(
    page.locator("[data-work] a[href$='/app/projects']"),
  ).toBeVisible();
});

test("partner shortcuts share the list and participation links stay in the SPA", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1550, height: 940 });
  await page.route("**/api/rpc/projects/scopes", (route) =>
    route.fulfill({ json: { json: { hosted: true, partner: true } } }),
  );
  const metrics = { projectCount: 1 };
  await page.route("**/api/rpc/projects/listPartner", (route) =>
    route.fulfill({
      json: {
        json: {
          scope: "partner",
          rows: [
            {
              id: "partner-project",
              partnershipId: "assigned-partnership",
              name: "Partner fixture",
              status: "open",
              location: null,
              country: "FR",
              startDate: "2026-03-01T00:00:00.000Z",
              endDate: "2026-03-12T00:00:00.000Z",
            },
          ],
          metrics: { filtered: metrics, whole: metrics },
        },
        meta: [
          ["date", "rows", 0, "startDate"],
          ["date", "rows", 0, "endDate"],
        ],
      },
    }),
  );
  await page.goto("/app/projects");
  const shortcuts = page.getByTestId("project-list-row");
  await expect(
    shortcuts.and(page.locator('[data-scope="hosted"]')).first(),
  ).toBeVisible();
  await expect(
    shortcuts
      .and(page.locator('[data-scope="partner"]'))
      .locator('[data-country="FR"] svg'),
  ).toBeVisible();
  await page.getByTestId("register-partner").click();
  const register = page.getByTestId("projects-index");
  await register
    .getByRole("table")
    .locator('a[href$="/assigned-partnership/participations"]')
    .click();
  await expect(page).toHaveURL(
    /\/app\/partnerships\/assigned-partnership\/participations$/,
  );
  await expect(
    page.locator("[data-work] a[href$='/app/projects']"),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.locator("[data-work] a[href$='/app/projects']"),
  ).toBeVisible();
});

test("register panels retarget an interrupted close and respect keyboard and reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/app/projects");
  const sort = page.getByTestId("register-sort");
  const fields = page.getByTestId("register-fields");
  const panel = page.getByTestId("register-panel");
  await sort.press("Enter");
  await expect(panel).toBeVisible();
  expect(await panel.evaluate((node) => node.getAnimations().length)).toBe(0);
  await page.evaluate(() => {
    const panel = document.querySelector('[data-testid="register-panel"]');
    if (!panel) throw new Error("Missing panel");
    const observer = new MutationObserver(() => {
      if (!panel.hasAttribute("inert")) return;
      for (const animation of panel.getAnimations()) animation.pause();
      observer.disconnect();
    });
    observer.observe(panel, { attributes: true, attributeFilter: ["inert"] });
  });
  await sort.click();
  await expect(panel).toHaveAttribute("inert", "");
  await fields.click();
  await expect(fields).toHaveAttribute("aria-expanded", "true");
  await expect(panel).not.toHaveAttribute("inert", "");
  await expect(panel.getByRole("checkbox").first()).toBeVisible();
  await fields.press("Enter");
  await expect(panel).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await sort.click();
  await expect(panel).toBeVisible();
  expect(
    await panel.evaluate((node) =>
      node.getAnimations({ subtree: true }).some((animation) => {
        const effect = animation.effect;
        return (
          effect instanceof KeyframeEffect &&
          effect
            .getKeyframes()
            .some((frame) => "height" in frame || "transform" in frame)
        );
      }),
    ),
  ).toBe(false);
  await sort.click();
  await expect(panel).toHaveCount(0);
});
