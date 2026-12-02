import { expect, test } from "./fixtures/artifact-privacy";

test("plays the shared route entrance for Organization, Team and Account settings", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/en-GB/projects");
  await expect(page.getByTestId("project-list")).toHaveAttribute(
    "data-hydrated",
    "true",
  );
  const root = page.locator("html");
  await root.evaluate((element) => {
    let entrances = 0;
    document.addEventListener("animationstart", (event) => {
      if (
        event.animationName === "vt-route-in-right" &&
        event.pseudoElement.startsWith("::view-transition-new")
      ) {
        element.setAttribute("data-route-entrances", String(++entrances));
      }
    });
  });

  await page.getByTestId("sidebar-nav-organization").click();
  await expect(page).toHaveURL(/\/organization$/);
  await expect(root).toHaveAttribute("data-route-entrances", "1");

  await page.getByTestId("sidebar-nav-team").click();
  await expect(page).toHaveURL(/\/organization\/team$/);
  await expect(root).toHaveAttribute("data-route-entrances", "2");

  await page
    .locator('header [data-testid="account-menu-trigger"]:visible')
    .click();
  await page.locator('a[role="menuitem"][href$="/user-settings"]').click();
  await expect(page).toHaveURL(/\/user-settings$/);
  await expect(root).toHaveAttribute("data-route-entrances", "3");
});

test("glides the shared tab indicator and follows the selected row when tabs wrap", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/en-GB/user-settings");
  const tabs = page.getByRole("tablist");
  const indicator = tabs.locator('[data-slot="tabs-indicator"]');
  await expect(indicator).toBeVisible();
  await indicator.evaluate((element) => {
    element.addEventListener("transitionrun", (event) => {
      if (event instanceof TransitionEvent && event.propertyName === "translate")
        element.setAttribute("data-indicator-glided", "true");
    });
  });
  await page.getByTestId("settings-tab-appearance").click();
  await expect(indicator).toHaveAttribute("data-indicator-glided", "true");

  await page.setViewportSize({ width: 320, height: 800 });
  // Force two rows even when the locale happens to have short labels.
  await tabs.evaluate((element) => {
    element.style.maxInlineSize = "9rem";
  });
  await expect
    .poll(() =>
      tabs.evaluate((list) => {
        const [first, second] = list.querySelectorAll('[role="tab"]');
        if (!first || !second) return 0;
        return (
          second.getBoundingClientRect().top - first.getBoundingClientRect().top
        );
      }),
    )
    .toBeGreaterThan(10);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(indicator).toHaveCSS(
    "transition-duration",
    /^(?:0|0\.00001|1e-0?5)s$/,
  );
  for (const id of ["settings-tab-account", "settings-tab-appearance"]) {
    await page.getByTestId(id).click();
    await expect
      .poll(() =>
        tabs.evaluate((list) => {
          const tab = list.querySelector('[aria-selected="true"]');
          const underline = list.querySelector('[data-slot="tabs-indicator"]');
          if (!tab || !underline) return Infinity;
          const tabBox = tab.getBoundingClientRect();
          const mark = underline.getBoundingClientRect();
          return Math.max(
            Math.abs(mark.left - tabBox.left),
            Math.abs(mark.width - tabBox.width),
            Math.abs(mark.bottom - tabBox.bottom),
          );
        }),
      )
      .toBeLessThan(3);
  }
});
