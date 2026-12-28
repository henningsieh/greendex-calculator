import { ORGANIZATION_ROLES } from "@greendex/auth/permissions";
import { db } from "@greendex/database";
import { projectsTable } from "@greendex/database/schema";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";

import { selectSpaCountry } from "./fixtures/country-selector";
import { fillSpaDate } from "./fixtures/date-picker";
import { PartnersWorkspaceFixture } from "./fixtures/partners-workspace";

test.describe("SPA Project creation", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("opens either entry point, retains failed input, and refreshes the register", async ({
    page,
    context,
    baseURL,
  }) => {
    const fixture = new PartnersWorkspaceFixture();
    try {
      await fixture.setup();
      await fixture.signIn(page);
      if (!baseURL) throw new Error("Missing browser base URL");
      await context.addCookies([
        { name: "shell_panel", value: "0:420:0:1", url: baseURL },
        { name: "panel_selection_project", value: "manage", url: baseURL },
      ]);
      await page.goto("/en-GB/app");
      await expect(page.getByTestId("spa-stat-hosted-total")).toHaveAttribute(
        "data-value",
        "0",
      );
      await page.getByTestId("destination-projects").click();

      const newProject = page.getByTestId("spa-new-project");
      const emptyCreate = page.getByTestId("spa-new-project-empty");
      const form = page.getByTestId("spa-create-project-form");
      const panel = page.locator('[data-shell-panel="workspace"]');
      await expect(page.getByTestId("register-hosted")).toBeEnabled();
      await page.getByTestId("register-partner").click();
      await expect(page.getByTestId("projects-empty")).toBeVisible();
      await expect(emptyCreate).toHaveCount(0);
      await expect(newProject).toBeVisible();
      await page.getByTestId("register-hosted").click();
      await emptyCreate.press("Enter");
      await expect(page).toHaveURL(/[?&]panel=new(?:&|$)/);
      await expect(panel).toBeFocused();
      await expect(panel.getByTestId("spa-create-project-form")).toBeVisible();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await page.getByTestId("shell-panel-close").press("Enter");
      await expect(page).not.toHaveURL(/[?&]panel=new(?:&|$)/);
      await expect(emptyCreate).toBeFocused();

      await emptyCreate.press("Enter");
      await expect(form).toBeVisible();
      const expand = page.getByTestId("shell-panel-expand");
      await expand.click();
      await expect(expand).toHaveAttribute("aria-expanded", "true");
      await expect(emptyCreate).toBeHidden();
      await form.getByTestId("spa-cancel-project").press("Enter");
      await expect(page).not.toHaveURL(/[?&]panel=new(?:&|$)/);
      await expect(emptyCreate).toBeVisible();
      await expect(emptyCreate).toBeFocused();

      await newProject.click();
      await expect(form).toBeVisible();
      await page.goBack();
      await expect(form).toBeHidden();
      await expect(newProject).toBeFocused();
      await page.goForward();
      await expect(form).toBeVisible();
      await page.reload();
      await expect(form).toBeVisible();

      const submit = form.getByTestId("spa-create-project");
      const name = form.getByTestId("spa-project-create-name");
      await submit.click();
      for (const field of ["name", "location", "country", "start", "end"]) {
        await expect(
          form.getByTestId(`spa-project-create-${field}`),
        ).toHaveAttribute("aria-invalid", "true");
      }

      const projectName = `First SPA Project ${fixture.suffix}`;
      await name.fill(projectName);
      await form.getByTestId("spa-project-create-location").fill("Berlin");
      await selectSpaCountry(
        form.getByTestId("spa-project-create-country"),
        "DE",
      );
      const start = form.getByTestId("spa-project-create-start");
      const end = form.getByTestId("spa-project-create-end");
      await fillSpaDate(end, "03/04/2027");
      await fillSpaDate(start, "04/04/2027");
      await submit.click();
      await expect(end).toHaveAttribute("aria-invalid", "true");
      await fillSpaDate(start, "01/04/2027");

      const endpoint = "**/api/rpc/projects/create";
      let requests = 0;
      let rejectRequest!: () => void;
      const hold = new Promise<void>((resolve) => {
        rejectRequest = resolve;
      });
      await page.route(endpoint, async (route) => {
        requests += 1;
        await hold;
        await route.abort();
      });
      try {
        await fillSpaDate(start, "not a date");
        await expect(start).toHaveAttribute("aria-invalid", "true");
        await submit.click();
        await expect(submit).toBeEnabled();
        expect(requests).toBe(0);
        await fillSpaDate(start, "01/04/2027");

        await submit.click();
        await expect.poll(() => requests).toBe(1);
        await expect(submit).toBeDisabled();
        await form.evaluate((element) => {
          if (element instanceof HTMLFormElement) element.requestSubmit();
        });
      } finally {
        rejectRequest();
      }
      await expect(page.getByTestId("spa-notification")).toHaveAttribute(
        "data-notification-type",
        "error",
      );
      await expect(form.getByRole("alert")).toHaveCount(0);
      expect(requests).toBe(1);
      await expect(name).toHaveValue(projectName);
      await expect(page).toHaveURL(/[?&]panel=new(?:&|$)/);
      await page.unroute(endpoint);

      await page.getByTestId("spa-notification").getByRole("button").click();
      await submit.click();
      await expect(page).toHaveURL(/\/en-GB\/app\/projects\/[^/?]+$/);
      const projectId = new URL(page.url()).pathname.split("/").at(-1);
      await expect(page.getByTestId("project-panel")).toBeVisible();
      await expect(page.getByTestId("manage-tab")).toHaveAttribute(
        "aria-selected",
        "true",
      );
      await expect(page.getByTestId("project-detail")).toBeVisible();
      expect(
        await db
          .select({
            id: projectsTable.id,
            name: projectsTable.name,
            country: projectsTable.country,
            startDate: projectsTable.startDate,
            endDate: projectsTable.endDate,
          })
          .from(projectsTable)
          .where(eq(projectsTable.organizationId, fixture.hostId)),
      ).toEqual([
        {
          id: projectId,
          name: projectName,
          country: "DE",
          startDate: new Date("2027-04-01"),
          endDate: new Date("2027-04-03"),
        },
      ]);

      await page.getByTestId("destination-projects").click();
      await expect(page.getByTestId("projects-empty")).toHaveCount(0);
      await expect(page.getByTestId("register-counts")).toHaveAttribute(
        "data-project-count",
        "1",
      );
      await expect(
        page
          .getByTestId("projects-index")
          .locator(`[data-project-id="${projectId}"]`)
          .filter({ visible: true }),
      ).toBeVisible();
      await expect(newProject).toBeVisible();
      await page.getByTestId("register-search").fill("no matches expected");
      const noMatch = page.getByTestId("projects-no-match");
      await expect(noMatch).toBeVisible();
      await expect(noMatch.getByRole("button")).toHaveCount(0);
      await expect(newProject).toBeVisible();

      await page.getByTestId("destination-dashboard").click();
      await expect(page.getByTestId("spa-stat-hosted-total")).toHaveAttribute(
        "data-value",
        "1",
      );
    } finally {
      await db
        .delete(projectsTable)
        .where(eq(projectsTable.organizationId, fixture.hostId));
      await fixture.teardown();
    }
  });

  test("cancel focuses the restored Project pane when it hides the register", async ({
    page,
    context,
    baseURL,
  }) => {
    const fixture = new PartnersWorkspaceFixture();
    try {
      await fixture.setup();
      await fixture.signIn(page);
      if (!baseURL) throw new Error("Missing browser base URL");
      await context.addCookies([
        { name: "shell_panel", value: "1:420:0:1", url: baseURL },
      ]);
      await page.setViewportSize({ width: 1600, height: 900 });
      await page.goto("/en-GB/app/projects");
      const opener = page.getByTestId("spa-new-project");
      const pane = page.locator('[data-shell-panel="workspace"]');
      const form = page.getByTestId("spa-create-project-form");
      await expect(pane).toBeVisible();
      await expect(opener).toBeEnabled();
      await opener.press("Enter");
      await expect(form).toBeVisible();
      await expect(pane).toBeFocused();
      await page.setViewportSize({ width: 390, height: 800 });
      await expect(opener).toBeHidden();

      await form.getByTestId("spa-cancel-project").press("Enter");
      await expect(page).not.toHaveURL(/[?&]panel=new(?:&|$)/);
      await expect(form).toBeHidden();
      await expect(opener).toBeHidden();
      await expect(pane).toBeFocused();
    } finally {
      await fixture.teardown();
    }
  });

  test("an assigned Project Coordinator cannot force open the create pane", async ({
    page,
  }) => {
    const fixture = new PartnersWorkspaceFixture();
    try {
      await fixture.setup(ORGANIZATION_ROLES.ProjectCoordinator);
      const project = await fixture.addProject("Assigned Project");
      await fixture.assignCoordinator(project.id);
      await fixture.signIn(page);
      await page.goto("/en-GB/app/projects?panel=new");
      await expect(page.getByTestId("register-hosted")).toBeVisible();
      await expect(page.getByTestId("register-partner")).toHaveCount(0);
      await expect(page.getByTestId("spa-new-project")).toHaveCount(0);
      await expect(page.getByTestId("spa-create-project-form")).toHaveCount(0);
      await expect(page.locator('[data-shell-panel="workspace"]')).toBeHidden();
    } finally {
      await fixture.teardown();
    }
  });
});

async function sampleDisclosureMotion(
  trigger: Locator,
  direction: "open" | "close",
) {
  const samples = await trigger.evaluate(async (button) => {
    if (!(button instanceof HTMLButtonElement))
      throw new Error("Missing disclosure button");
    const section = button.closest("section");
    const chevron = button.querySelector("svg");
    if (!section || !chevron) throw new Error("Missing disclosure elements");
    const started = new Promise<void>((resolve) => {
      const properties = new Set<string>();
      const onTransition = (event: TransitionEvent) => {
        properties.add(event.propertyName);
        if (properties.has("height") && properties.has("transform")) {
          section.removeEventListener("transitionrun", onTransition);
          resolve();
        }
      };
      section.addEventListener("transitionrun", onTransition);
    });
    button.click();
    await started;
    const animations = section.getAnimations({ subtree: true });
    let frames;
    try {
      for (const animation of animations) animation.pause();
      frames = [0, 0.5, 0.99].map((fraction) => {
        for (const animation of animations) {
          const endTime = animation.effect?.getComputedTiming().endTime;
          if (typeof endTime !== "number" || endTime <= 0)
            throw new Error("Expected a time-based disclosure transition");
          animation.currentTime = endTime * fraction;
        }
        return {
          height: section.getBoundingClientRect().height,
          rotation: getComputedStyle(chevron).transform,
        };
      });
    } finally {
      for (const animation of animations) animation.play();
    }
    await Promise.all(animations.map((animation) => animation.finished));
    return frames;
  });
  const [first, middle, last] = samples;
  expect(first).toBeDefined();
  expect(middle).toBeDefined();
  expect(last).toBeDefined();
  if (!first || !middle || !last) throw new Error("Missing motion samples");
  if (direction === "open") {
    expect(middle.height).toBeGreaterThan(first.height);
    expect(middle.height).toBeLessThan(last.height);
  } else {
    expect(middle.height).toBeLessThan(first.height);
    expect(middle.height).toBeGreaterThan(last.height);
  }
  expect(middle.rotation).not.toBe(first.rotation);
  expect(middle.rotation).not.toBe(last.rotation);
}

async function reverseDisclosureMotion(trigger: Locator) {
  await trigger.evaluate(async (button) => {
    if (!(button instanceof HTMLButtonElement))
      throw new Error("Missing disclosure button");
    const section = button.closest("section");
    if (!section) throw new Error("Missing disclosure section");
    const started = new Promise<void>((resolve) => {
      const properties = new Set<string>();
      const onTransition = (event: TransitionEvent) => {
        properties.add(event.propertyName);
        if (properties.has("height") && properties.has("transform")) {
          section.removeEventListener("transitionrun", onTransition);
          resolve();
        }
      };
      section.addEventListener("transitionrun", onTransition);
    });
    button.click();
    await started;
    const animations = section.getAnimations({ subtree: true });
    if (!animations.length) throw new Error("Missing disclosure transition");
    for (const animation of animations) {
      animation.pause();
      const endTime = animation.effect?.getComputedTiming().endTime;
      if (typeof endTime !== "number")
        throw new Error("Expected timed transition");
      animation.currentTime = endTime / 2;
      animation.play();
    }
    button.click();
  });
}

test("the register and shortcuts have independent controls while the list loads", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1550, height: 940 });
  let browserScopeRequests = 0;
  const scopeUrl = "**/api/rpc/projects/scopes";
  await page.route(scopeUrl, (route) => {
    browserScopeRequests++;
    return route.abort();
  });
  await page.goto("/app/projects");
  const register = page.getByTestId("projects-index");
  await expect(register.getByRole("table")).toBeVisible();
  const shortcut = page.getByTestId("project-list-row").first();
  await expect(shortcut.locator("[data-country] svg")).toBeVisible();
  expect(browserScopeRequests).toBe(0);
  await page.unroute(scopeUrl);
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
    await expect(headers.nth(5)).toHaveCount(1);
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
  const detailResponse = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/rpc/projects/get") && response.ok(),
  );
  await card.locator('a[href$="?panel=people"]').click();
  await expect(page).toHaveURL(/\/app\/projects\/[^/?]+\?panel=people$/);
  const { json: detail } = await (await detailResponse).json();
  await expect(
    page.getByTestId("people-tab").locator("[data-count]"),
  ).toHaveAttribute("data-count", String(detail.participantCount));
  await expect(
    page.getByTestId("manage-tab").locator("[data-count]"),
  ).toHaveAttribute("data-count", String(detail.partnerOrganizations.length));
  await expect(page.getByTestId("people-search")).toBeVisible();
  await page.getByTestId("shell-panel-close").click();
  const partnersTab = page.getByTestId("manage-tab");
  await page.getByTestId("project-actions").click();
  const openPartners = page.getByTestId("project-open-management");
  await expect(openPartners.locator("svg.lucide-hotel")).toBeVisible();
  await openPartners.click();
  await expect(partnersTab).toHaveAttribute("aria-selected", "true");
  await expect(partnersTab.locator("svg.lucide-hotel")).toBeVisible();
  await page.getByTestId("shell-panel-close").click();
  await expect(page).not.toHaveURL(/panel=people/);
  await expect(
    page.getByTestId("project-detail").getByTestId("project-status"),
  ).toHaveAttribute("data-status", /^(open|ready|archived)$/);
  await page.reload();
  await expect(page.getByTestId("shell-panel-open")).toBeVisible();
  await page.getByTestId("project-open-people").click();
  await expect(page.getByTestId("people-search")).toBeVisible();
});

function hostedOrganizations(ids: string[]) {
  return ids.map((id) => ({
    id,
    name: id,
    country: "FR",
    participants: [
      { id, displayName: id, email: null, country: "FR", agreement: "pending" },
    ],
  }));
}

test("hosted groups under four open without entrance motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.route("**/api/rpc/participations/listHostedReport", (route) =>
    route.fulfill({
      json: {
        json: {
          organizations: hostedOrganizations(["one", "two"]),
        },
      },
    }),
  );
  await page.goto("/app/projects");
  const hosted = page
    .getByTestId("project-list-row")
    .and(page.locator('[data-scope="hosted"]'))
    .first();
  const href = await hosted.getAttribute("href");
  await page.goto(`${href}?panel=people`);
  const groups = page.getByTestId("people-group");
  await expect(groups).toHaveCount(2);
  for (const group of await groups.all()) {
    await expect(group).toHaveAttribute("aria-expanded", "true");
    await expect(
      group.locator("..").locator("..").getByTestId("host-person"),
    ).toBeVisible();
    expect(
      await group.evaluate(
        (button) =>
          button.closest("section")!.getAnimations({ subtree: true }).length,
      ),
    ).toBe(0);
  }
});

test("hosted groups retain independent search defaults and disclosure motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.route("**/api/rpc/participations/listHostedReport", (route) =>
    route.fulfill({
      json: {
        json: {
          organizations: hostedOrganizations(["one", "two", "three", "four"]),
        },
      },
    }),
  );
  await page.goto("/app/projects");
  const hosted = page
    .getByTestId("project-list-row")
    .and(page.locator('[data-scope="hosted"]'))
    .first();
  const href = await hosted.getAttribute("href");
  await page.goto(`${href}?panel=people`);
  const groups = page.getByTestId("people-group");
  await expect(groups).toHaveCount(4);
  await expect(groups.first()).toHaveAttribute("aria-expanded", "false");
  await sampleDisclosureMotion(groups.first(), "open");
  await groups.nth(1).press("Space");
  await expect(groups.first()).toHaveAttribute("aria-expanded", "true");
  await expect(groups.nth(1)).toHaveAttribute("aria-expanded", "true");
  await reverseDisclosureMotion(groups.first());
  await expect(groups.first()).toHaveAttribute("aria-expanded", "true");
  await expect(
    groups.first().locator("..").locator("..").locator("[inert]"),
  ).toHaveCount(0);
  await groups.first().evaluate(async (button) => {
    await Promise.all(
      button
        .closest("section")!
        .getAnimations({ subtree: true })
        .map((animation) => animation.finished.catch(() => {})),
    );
  });
  await sampleDisclosureMotion(groups.first(), "close");
  await expect(groups.first()).toHaveAttribute("aria-expanded", "false");
  await expect(groups.nth(1)).toHaveAttribute("aria-expanded", "true");
  await page.getByTestId("people-search").fill("one");
  await expect(groups).toHaveCount(1);
  await expect(groups.first()).toHaveAttribute("aria-expanded", "true");
  expect(
    await groups
      .first()
      .evaluate(
        (button) =>
          button.closest("section")!.getAnimations({ subtree: true }).length,
      ),
  ).toBe(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await groups.first().press("Enter");
  await expect(groups.first()).toHaveAttribute("aria-expanded", "false");
  await groups.first().press("Enter");
  await expect(groups.first()).toHaveAttribute("aria-expanded", "true");
  expect(
    await groups
      .first()
      .evaluate(
        (button) =>
          button.closest("section")!.getAnimations({ subtree: true }).length,
      ),
  ).toBe(0);
});

test("partner shortcuts share the list and participation links stay in the SPA", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1550, height: 940 });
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
  await page.route("**/api/rpc/duplicateReviews/list", (route) =>
    route.fulfill({ json: { json: [] } }),
  );
  const pageErrors: Error[] = [];
  page.on("pageerror", (error) => pageErrors.push(error));
  await mockPartnerProject(page);
  await page.route("**/api/rpc/participations/listPartnership", (route) =>
    route.fulfill({
      json: {
        json: {
          organizationNames: { partner: "Partner" },
          participations: [
            { id: "person", displayName: "Example", email: null, country: "FR" },
          ],
          invitations: [],
          registrationLinks: [],
          organizerCount: null,
          organizers: null,
          projectArchived: false,
        },
      },
    }),
  );
  await page.getByTestId("register-partner").click();
  const register = page.getByTestId("projects-index");
  await register
    .getByRole("table")
    .locator('a[href$="/partner-project?panel=people"]')
    .click();
  await expect(page).toHaveURL(/\/app\/projects\/partner-project\?panel=people$/);
  await expect(
    page.getByTestId("project-detail").getByTestId("project-status"),
  ).toHaveAttribute("data-status", "ready");
  const person = page.getByTestId("partner-person");
  await expect(person).toBeVisible();
  await expect(person).toHaveAttribute("aria-expanded", "false");
  await sampleDisclosureMotion(person, "open");
  await expect(person).toHaveAttribute("aria-expanded", "true");
  await sampleDisclosureMotion(person, "close");
  await expect(person).toHaveAttribute("aria-expanded", "false");
  await reverseDisclosureMotion(person);
  await expect(person).toHaveAttribute("aria-expanded", "false");
  await expect(
    person.locator("..").locator("..").locator("[data-slot=collapsible-panel]"),
  ).toHaveCount(0);
  await person.press("Enter");
  await expect(person).toHaveAttribute("aria-expanded", "true");
  await page.getByTestId("people-search").fill("zzzz");
  await expect(page.getByTestId("partner-person")).toHaveCount(0);
  await page.getByTestId("manage-tab").click();
  const invitations = page.getByTestId("manage-invitations");
  await expect(invitations).toBeVisible();
  await expect(invitations).toHaveAttribute("aria-expanded", "false");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await invitations.press("Enter");
  await expect(invitations).toHaveAttribute("aria-expanded", "true");
  expect(
    await invitations
      .locator("..")
      .locator("..")
      .evaluate((section) => section.getAnimations({ subtree: true }).length),
  ).toBe(0);
  await invitations.press("Space");
  await expect(invitations).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByTestId("add-registered")).toHaveCount(0);
  await expect(page.getByTestId("manage-organizers")).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId("partner-person")).toBeVisible();
  expect(pageErrors).toEqual([]);
});

async function mockPartnerProject(page: Page) {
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
}

test("Group Organizers separate assignments from eligible members and refresh both counts", async ({
  page,
}) => {
  const { user, session } = await (
    await page.request.get("/api/auth/get-session")
  ).json();
  const members = ["owner", "coordinator", "participant"].map((role) => ({
    userId: role,
    role,
    name: role,
    email: `${role}@example.invalid`,
  }));
  const assigned = new Set(["owner"]);
  const writes: string[] = [];
  await mockPartnerProject(page);
  await page.route("**/api/rpc/duplicateReviews/list", (route) =>
    route.fulfill({ json: { json: [] } }),
  );
  await page.route("**/api/rpc/organizations/listMembers", (route) =>
    route.fulfill({ json: { json: { members } } }),
  );
  await page.route("**/api/rpc/participations/listPartnership", (route) =>
    route.fulfill({
      json: {
        json: {
          organizationNames: { partner: "Partner" },
          participations: [],
          invitations: [],
          registrationLinks: [],
          projectArchived: false,
          entryContext: {
            userId: user.id,
            partnerOrganizationId: session.activeOrganizationId,
            hostOrganizationId: "host",
            assignedCoordinator: false,
          },
          organizers: members.filter((member) => assigned.has(member.userId)),
          organizerCount: assigned.size,
        },
      },
    }),
  );
  await page.route(
    "**/api/rpc/projectPartnerships/{assignPartnerCoordinator,removePartnerCoordinator}",
    (route) => {
      const request = route.request();
      const { userId, partnershipId } = request.postDataJSON().json;
      expect(partnershipId).toBe("assigned-partnership");
      const add = request.url().endsWith("/assignPartnerCoordinator");
      writes.push(`${add ? "assign" : "revoke"}:${userId}`);
      if (add) assigned.add(userId);
      else assigned.delete(userId);
      return route.fulfill({
        json: { json: add ? { assigned: true } : { removed: true } },
      });
    },
  );
  await page.goto("/app/projects/partner-project?panel=people");
  await page.getByTestId("manage-tab").click();
  const manage = page.getByTestId("manage-organizers");
  await manage.click();
  const rows = page.getByTestId("assigned-organizer");
  const candidates = page.getByTestId("organizer-candidate");
  async function expectCount(count: number) {
    await expect(rows).toHaveCount(count);
    await expect(manage.locator("[data-count]")).toHaveAttribute(
      "data-count",
      String(count),
    );
    await expect(page.getByTestId("organizer-summary")).toHaveAttribute(
      "data-count",
      String(count),
    );
    await expect(rows.getByRole("button")).toHaveCount(count);
  }
  await expectCount(1);
  await expect(candidates).toHaveCount(0);
  const addOrganizer = page.getByTestId("add-organizer");
  await expect
    .poll(() =>
      manage.evaluate(
        (button) =>
          button.closest("section")!.getAnimations({ subtree: true }).length,
      ),
    )
    .toBe(0);
  await addOrganizer.focus();
  await expect(addOrganizer).toBeFocused();
  await manage.evaluate(async (button) => {
    if (!(button instanceof HTMLButtonElement))
      throw new Error("Missing management disclosure button");
    const section = button.closest("section");
    if (!section) throw new Error("Missing disclosure section");
    const started = new Promise<void>((resolve) => {
      section.addEventListener("transitionrun", () => resolve(), { once: true });
    });
    button.click();
    await started;
    for (const animation of section.getAnimations({ subtree: true }))
      animation.pause();
  });
  try {
    await expect(manage).toHaveAttribute("aria-expanded", "false");
    await expect(addOrganizer).toBeAttached();
    await expect(addOrganizer).not.toBeFocused();
    await addOrganizer.evaluate((button) => {
      if (!(button instanceof HTMLElement))
        throw new Error("Missing organizer action element");
      button.focus();
    });
    await expect(addOrganizer).not.toBeFocused();
    await manage.focus();
    await page.keyboard.press("Tab");
    await expect(addOrganizer).not.toBeFocused();
  } finally {
    await manage.evaluate((button) => {
      button
        .closest("section")
        ?.getAnimations({ subtree: true })
        .forEach((animation) => animation.play());
    });
  }
  await manage.click();
  await expect(manage).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByTestId("add-organizer")).toBeVisible();
  await page.getByTestId("add-organizer").click();
  await expect(candidates).toHaveCount(1);
  await expect(candidates.getByRole("button")).toHaveCount(1);
  const search = page.getByTestId("partner-tools").getByTestId("people-search");
  await search.fill("participant@example.invalid");
  await expect(candidates).toHaveCount(0);
  await search.fill("coordinator@example.invalid");
  await candidates.getByRole("button").click();
  await expectCount(2);
  await expect(page.getByTestId("add-organizer")).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await page.getByTestId("add-organizer").click();
  await expect(candidates).toHaveCount(0);
  await rows.last().getByRole("button").click();
  await page.getByTestId("confirm-dialog-cancel").click();
  expect(writes).toEqual(["assign:coordinator"]);
  await rows.last().getByRole("button").click();
  await page.getByTestId("confirm-dialog-execute").click();
  await expectCount(1);
  await expect(candidates).toHaveCount(1);
  await rows.getByRole("button").click();
  await page.getByTestId("confirm-dialog-execute").click();
  await expectCount(0);
  await expect(candidates).toHaveCount(2);
  expect(writes).toEqual([
    "assign:coordinator",
    "revoke:coordinator",
    "revoke:owner",
  ]);
});

test("register panels retarget an interrupted close and respect keyboard and reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/app/projects");
  const sort = page.getByTestId("register-sort");
  const fields = page.getByTestId("register-fields");
  const panel = page.getByTestId("register-panel");
  // The sort button is server-rendered; results arrive after register hydration.
  await expect(
    page
      .getByTestId("projects-index")
      .locator("[data-project-id]:visible")
      .first(),
  ).toBeVisible();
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

test("removing a Project Partnership requires a decision before updating the workspace", async ({
  page,
}) => {
  const partnershipId = "confirmation-fixture";
  let removed = false;
  await page.route("**/api/rpc/projects/get", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.json.archived = false;
    body.json.partnerOrganizations = removed
      ? []
      : [
          {
            id: partnershipId,
            organizationId: "confirmation-partner",
            organizationName: "Confirmation fixture",
            assignedAt: "2026-03-01T00:00:00.000Z",
            claimStatus: null,
          },
        ];
    body.meta = (body.meta ?? []).filter(
      ([, field]: [string, string]) => field !== "partnerOrganizations",
    );
    if (!removed)
      body.meta.push(["date", "partnerOrganizations", 0, "assignedAt"]);
    await route.fulfill({ json: body });
  });
  const writes: unknown[] = [];
  await page.route("**/api/rpc/projectPartnerships/remove", (route) => {
    writes.push(route.request().postDataJSON().json);
    removed = true;
    return route.fulfill({ json: { json: {} } });
  });
  await page.goto("/app/projects");
  await page
    .getByTestId("project-list-row")
    .and(page.locator('[data-scope="hosted"]'))
    .first()
    .click();
  await page.getByTestId("project-actions").click();
  await page.getByTestId("project-open-management").click();
  const trigger = page.getByTestId("remove-project-partnership");
  const dialog = page.getByRole("dialog");
  const cancel = dialog.getByTestId("confirm-dialog-cancel");
  await trigger.press("Enter");
  await expect(cancel).toBeFocused();
  await cancel.click();
  await expect(trigger).toBeFocused();
  expect(writes).toEqual([]);

  await trigger.click();
  await dialog.getByTestId("confirm-dialog-execute").click();
  await expect(dialog).toBeHidden();
  await expect(trigger).toHaveCount(0);
  await expect(page.getByTestId("spa-notification")).toHaveAttribute(
    "data-type",
    "success",
  );
  expect(writes).toEqual([{ id: partnershipId }]);
});

test("project lifecycle confirms before writing and keeps a failed reopen reason for retry", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1500, height: 940 });
  let status: "ready" | "archived" = "ready";
  const writes: string[] = [];
  const reopenReasons: string[] = [];
  const dialog = page.getByRole("dialog");
  const archiveDialogStates: boolean[] = [];
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/rpc/projects/get", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    Object.assign(body.json, {
      status,
      archived: status === "archived",
      canArchive: status === "ready",
      canReopen: status === "archived",
    });
    await route.fulfill({ json: body });
  });
  await page.route("**/api/rpc/projects/{archive,reopen}", async (route) => {
    const method = route.request().url().split("/").at(-1)!;
    writes.push(method);
    if (method === "archive") {
      archiveDialogStates.push(await dialog.isVisible());
      await gate;
    }
    if (method === "reopen") {
      reopenReasons.push(route.request().postDataJSON().json.reason);
      if (reopenReasons.length === 1) {
        return route.fulfill({ status: 500, json: {} });
      }
    }
    status = method === "archive" ? "archived" : "ready";
    return route.fulfill({ json: { json: {} } });
  });
  await page.goto("/app/projects");
  await page
    .getByTestId("project-list-row")
    .and(page.locator('[data-scope="hosted"]'))
    .first()
    .click();
  const trigger = page.getByTestId("project-actions");
  const lifecycle = page.getByTestId("project-lifecycle");
  const confirm = dialog.getByTestId("confirm-dialog-execute");
  const cancel = dialog.getByTestId("confirm-dialog-cancel");
  await expect(page.getByTestId("agreement-version")).toBeVisible();
  await trigger.press("Enter");
  await page.keyboard.press("End");
  await expect(lifecycle).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeVisible();
  await expect(cancel).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  expect(writes).toEqual([]);
  await trigger.click();
  await lifecycle.click();
  const notification = page.getByTestId("spa-notification");
  await confirm.click();
  try {
    await expect.poll(() => archiveDialogStates).toEqual([false]);
    await expect(dialog).toBeHidden();
    await expect(notification).toHaveAttribute("data-type", "loading");
    await expect(notification).toBeInViewport();
    await expect(trigger).toBeFocused();
    await trigger.click();
    await expect(lifecycle).toBeDisabled();
    await page.keyboard.press("Escape");
  } finally {
    release();
  }
  await expect(dialog).toBeHidden();
  await expect(notification).toHaveAttribute("data-type", "success");
  await expect(notification).toHaveCount(1);
  await notification.getByRole("button").click();
  await expect(notification).toHaveCount(0);
  await expect(
    page.getByTestId("project-detail").getByTestId("project-status"),
  ).toHaveAttribute("data-status", "archived");
  await trigger.click();
  await lifecycle.click();
  const reason = dialog.getByRole("textbox");
  await expect(confirm).toBeDisabled();
  await reason.fill("   ");
  await expect(confirm).toBeDisabled();
  await reason.fill(" \u2028 ");
  await expect(confirm).toBeDisabled();
  await reason.fill("Cancelled reason");
  await expect(confirm).toBeEnabled();
  await cancel.click();
  await expect(trigger).toBeFocused();
  expect(writes).toEqual(["archive"]);

  await trigger.click();
  await lifecycle.click();
  await expect(reason).toHaveValue("");
  const submittedReason = "Administration\u2028updated";
  await reason.fill(`  ${submittedReason}  `);
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(dialog).toBeHidden();
  await expect(notification).toHaveAttribute("data-type", "error");
  await expect(
    page.getByTestId("project-detail").getByTestId("project-status"),
  ).toHaveAttribute("data-status", "archived");
  await notification.getByRole("button").click();
  await trigger.click();
  await expect(lifecycle).toBeEnabled();
  await lifecycle.click();
  await expect(reason).toHaveValue(`  ${submittedReason}  `);
  await confirm.click();
  await expect(dialog).toBeHidden();
  await expect(notification).toHaveAttribute("data-type", "success");
  await expect(
    page.getByTestId("project-detail").getByTestId("project-status"),
  ).toHaveAttribute("data-status", "ready");
  expect(writes).toEqual(["archive", "reopen", "reopen"]);
  expect(reopenReasons).toEqual([submittedReason, submittedReason]);
  await page
    .getByTestId("project-detail")
    .locator("a[href$='/app/projects']")
    .click();
  await expect(page.getByTestId("projects-index")).toBeVisible();
});

test("panel selection follows the workspace while People links are one-off intent", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/app/projects");
  const card = page
    .getByTestId("projects-index")
    .locator("li[data-project-id]")
    .first();
  const shortcut = card.locator('a[href$="?panel=people"]');
  const shortcutHref = await shortcut.getAttribute("href");
  expect(shortcutHref).toBeTruthy();
  const projectHref = shortcutHref!.split("?")[0];

  const projectPanel = page
    .getByTestId("project-panel")
    .filter({ visible: true });
  const manageTab = projectPanel.getByTestId("manage-tab");
  await page.goto(projectHref);
  await expect(page.getByTestId("project-panel")).toBeAttached();
  await page.getByTestId("shell-panel-open").click();
  await manageTab.click();
  await expect(manageTab).toHaveAttribute("aria-selected", "true");
  expect(new URL(page.url()).searchParams.has("panel")).toBe(false);
  await page.addInitScript(() => {
    document.addEventListener("transitionrun", (event) => {
      if (
        event.target instanceof HTMLElement &&
        event.target.matches('[data-shell-region="panel"]')
      ) {
        event.target.dataset.restoredWithMotion = "true";
      }
    });
  });
  await page.reload();
  await expect(manageTab).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("complementary")).toHaveCount(1);
  await expect(page.getByRole("complementary")).not.toHaveAttribute(
    "data-restored-with-motion",
    "true",
  );

  await page.goto("/app/settings");
  await expect(page.getByTestId("project-panel")).toHaveCount(0);
  await page.getByTestId("spa-settings-edit-name").click();
  await expect(page.getByTestId("spa-settings-edit-name")).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await page.goto("/app");
  await expect(page.getByTestId("project-panel")).toHaveCount(0);
  await page.goto(projectHref);
  await expect(manageTab).toHaveAttribute("aria-selected", "true");

  await page.goto("/app/projects");
  await expect(page.getByTestId("project-panel")).toHaveCount(0);
  const cards = page.getByTestId("projects-index").locator("li[data-project-id]");
  const secondCard = cards.nth(1);
  const secondProject = secondCard.locator("h3 a");
  await expect(secondProject).toBeVisible();
  const secondId = await secondCard.getAttribute("data-project-id");
  await secondProject.click();
  await expect(page.locator("[data-project-panel]:visible")).toHaveAttribute(
    "data-project-id",
    secondId!,
  );
  await expect(manageTab).toHaveAttribute("aria-selected", "true");
  await page.goBack();
  await cards.first().locator('a[href$="?panel=people"]').click();
  await expect(page).toHaveURL(new URL(shortcutHref!, page.url()).href);
  await expect(projectPanel.getByTestId("people-tab")).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page.goBack();
  await page
    .getByTestId("projects-index")
    .locator("li[data-project-id]")
    .first()
    .locator("h3 a")
    .click();
  await expect(page).toHaveURL(new URL(projectHref, page.url()).href);
  await expect(manageTab).toHaveAttribute("aria-selected", "true");
});

const partnerRoster = {
  organizationNames: { partner: "Partner" },
  participations: [
    { id: "person", displayName: "Example", email: null, country: "FR" },
  ],
  invitations: [],
  registrationLinks: [],
  organizerCount: null,
  organizers: null,
  projectArchived: false,
};

async function panelGeometry(page: Page) {
  return Promise.all([
    page.getByTestId("shell-panel-close").boundingBox(),
    page.getByTestId("shell-panel-expand").boundingBox(),
    page
      .getByTestId("project-panel-skeleton")
      .or(page.getByTestId("project-panel").getByRole("tablist"))
      .boundingBox(),
  ]);
}

for (const relationship of ["hosted", "partner"] as const) {
  test(`Project panel loading: ${relationship} tabs stay usable before the roster arrives`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const project = Promise.withResolvers<void>();
    const roster = Promise.withResolvers<void>();
    const hosted = relationship === "hosted";
    if (!hosted) {
      await mockPartnerProject(page);
      await page.route("**/api/rpc/duplicateReviews/list", (route) =>
        route.fulfill({ json: { json: [] } }),
      );
    }
    await page.route("**/api/rpc/projects/get", async (route) => {
      await project.promise;
      if (!hosted) return route.fallback();
      const body = await (await route.fetch()).json();
      body.json.archived = true;
      body.json.status = "archived";
      await route.fulfill({ json: body });
    });
    await page.route(
      `**/api/rpc/participations/${hosted ? "listHostedReport" : "listPartnership"}`,
      async (route) => {
        await roster.promise;
        if (hosted) return route.continue();
        await route.fulfill({ json: { json: partnerRoster } });
      },
    );
    try {
      let href = "/app/projects/partner-project";
      if (hosted) {
        await page.goto("/app/projects");
        href = (await page
          .getByTestId("project-list-row")
          .and(page.locator('[data-scope="hosted"]'))
          .first()
          .getAttribute("href"))!;
      }
      await page.goto(`${href}?panel=people`);
      const panel = page.getByTestId("project-panel");
      await expect(page.getByTestId("project-panel-skeleton")).toBeVisible();
      await expect(panel).toHaveCount(0);
      await expect(
        page.getByTestId(/^(hosted|partner)-(people|management)-skeleton$/),
      ).toHaveCount(0);
      // Let the People shortcut finish opening while Project data is still held.
      await page
        .locator('[data-shell-panel="workspace"]')
        .evaluate(async (node) => {
          await Promise.all(
            node.getAnimations().map((animation) => animation.finished),
          );
        });
      const initial = await panelGeometry(page);
      project.resolve();
      const people = panel.getByTestId("people-tab");
      const manage = panel.getByTestId("manage-tab");
      await expect(people).toHaveAttribute("aria-selected", "true");
      expect(await panelGeometry(page)).toEqual(initial);
      await expect(people.locator("[data-count]")).toHaveCount(1);
      await expect(manage.locator("[data-count]")).toHaveCount(hosted ? 1 : 0);
      const loading = panel
        .getByRole("tabpanel")
        .getByTestId(`${relationship}-people-skeleton`);
      await expect(loading).toBeVisible();
      const tabPositions = () =>
        panel
          .getByRole("tab")
          .evaluateAll((tabs) =>
            tabs.map((tab) => tab.getBoundingClientRect().toJSON()),
          );
      const positions = await tabPositions();
      await manage.click();
      await expect(manage).toHaveAttribute("aria-selected", "true");
      await expect(loading).toBeHidden();
      if (hosted) {
        await expect(panel.getByTestId("project-archive-notice")).toBeVisible();
        await expect(panel.getByTestId("setup-links")).toBeVisible();
        await expect(panel.getByTestId("assign-partner")).toHaveCount(0);
      } else {
        await expect(
          panel.getByTestId("partner-management-skeleton"),
        ).toBeVisible();
      }
      await people.click();
      await expect(loading).toBeVisible();
      roster.resolve();
      await expect(panel.getByTestId("people-search")).toBeVisible();
      expect(await panelGeometry(page)).toEqual(initial);
      expect(await tabPositions()).toEqual(positions);
    } finally {
      project.resolve();
      roster.resolve();
    }
  });
}

test("Project panel loading: local retry and failed refresh retain same-record work", async ({
  page,
}) => {
  await mockPartnerProject(page);
  await page.route("**/api/rpc/duplicateReviews/list", (route) =>
    route.fulfill({ json: { json: [] } }),
  );
  let fail = true;
  const roster = "**/api/rpc/participations/listPartnership";
  await page.route(roster, (route) =>
    !fail
      ? route.fulfill({ json: { json: partnerRoster } })
      : route.fulfill({ status: 503 }),
  );
  await page.goto("/app/projects/partner-project?panel=people");
  const panel = page.getByTestId("project-panel");
  const retry = panel
    .getByRole("tabpanel")
    .getByRole("alert")
    .getByRole("button");
  await expect(retry).toBeVisible();
  await panel.getByTestId("manage-tab").click();
  await expect(panel.getByTestId("manage-tab")).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(retry).toBeVisible();
  fail = false;
  await retry.click();
  await expect(panel.getByTestId("manage-invitations")).toBeVisible();
  await panel.getByTestId("people-tab").click();
  const person = panel.getByTestId("partner-person");
  await person.click();
  fail = true;
  await page.clock.setFixedTime(new Date(Date.now() + 60_000));
  await page.route("**/api/rpc/projects/get", (route) =>
    route.fulfill({ status: 503 }),
  );
  const failed = [roster, "**/api/rpc/projects/get"].map((url) =>
    page.waitForResponse(url),
  );
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange", { bubbles: true })),
  );
  for (const response of await Promise.all(failed))
    expect(response.status()).toBe(503);
  await expect(panel.getByRole("alert")).toHaveCount(2);
  await expect(person).toHaveAttribute("aria-expanded", "true");
  await expect(panel.getByTestId("people-tab")).toHaveAttribute(
    "aria-selected",
    "true",
  );
});

test("Project panel loading: a late Partner roster cannot replace a Hosted selection", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockPartnerProject(page);
  const roster = Promise.withResolvers<void>();
  const url = "**/api/rpc/participations/listPartnership";
  await page.route(url, async (route) => {
    await roster.promise;
    await route.fulfill({ json: { json: partnerRoster } });
  });
  try {
    const pending = page.waitForRequest(url);
    await page.goto("/app/projects/partner-project?panel=people");
    const request = await pending;
    await page.unroute("**/api/rpc/projects/get");
    const row = page
      .getByTestId("project-list-row")
      .and(page.locator('[data-scope="hosted"]'))
      .first();
    const id = (await row.getAttribute("href"))!.split("/").at(-1)!;
    await row.click();
    const panel = page.locator("[data-project-panel]:visible");
    await expect(panel).toHaveAttribute("data-project-id", id);
    await expect(panel.getByTestId("people-search")).toBeVisible();
    roster.resolve();
    // Switching records can cancel the old query before its response arrives.
    await (await request.response())?.finished();
    await expect(panel).toHaveAttribute("data-project-id", id);
    await expect(panel.getByTestId("partner-person")).toHaveCount(0);
    await expect(
      panel.getByTestId("manage-tab").locator("[data-count]"),
    ).toHaveCount(1);
  } finally {
    roster.resolve();
  }
});
