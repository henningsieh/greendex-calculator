import { randomUUID } from "node:crypto";

import { db } from "@greendex/database";
import {
  projectPartnerOrganizationsTable,
  projectsTable,
} from "@greendex/database/schema";
import { expect, test } from "@playwright/test";
import { eq, inArray } from "drizzle-orm";

import projectMessages from "@/messages/en-GB/projects.json" with { type: "json" };

import { CostTrackerProjectFixture } from "./fixtures/cost-tracker-project";

const fixture = new CostTrackerProjectFixture();

function listURL(pageURL: string) {
  const url = new URL(pageURL);
  // Internal links render the active locale; compare the route, not the prefix.
  return `${url.pathname.replace(/^\/[a-z]{2}(?:-[A-Z]{2})?(?=\/)/, "")}${url.search}`;
}

function isRPCRequest(url: string) {
  return new URL(url).pathname.startsWith("/api/rpc");
}

test.describe("Cost Tracker Project production path", () => {
  test.beforeAll(async () => {
    await fixture.setup();
  });

  test.afterAll(async () => {
    await fixture.teardown();
  });

  test("filters by one Status facet, keeps the selection in the URL and opens an archived Project read-only", async ({
    page,
  }) => {
    const [project] = await db
      .select()
      .from(projectsTable)
      .where(eq(projectsTable.id, fixture.projectId));
    if (!project) throw new Error("Project fixture is missing");
    const prefix = `Status facet ${randomUUID()}`;
    const archivedId = randomUUID();
    await db.insert(projectsTable).values({
      id: archivedId,
      organizationId: project.organizationId,
      name: `${prefix} Archived`,
      startDate: new Date("2026-01-01T00:00:00.000Z"),
      endDate: new Date("2026-01-02T00:00:00.000Z"),
      location: "Berlin",
      country: "DE",
      costTrackerArchived: true,
    });
    try {
      await page.goto(`/app/projects?search=${encodeURIComponent(prefix)}`);
      const register = page.getByTestId("projects-index");
      await expect(register.getByTestId("projects-no-match")).toBeVisible();
      await register.getByTestId("register-filters").click();
      const { statusFilter, status } = projectMessages.projects.list;
      const statuses = register.getByRole("region", {
        name: statusFilter,
        exact: true,
      });
      const archived = statuses.getByRole("checkbox", {
        name: status.archived,
        exact: true,
      });
      await expect(archived).not.toBeChecked();
      await expect(statuses.getByRole("checkbox", { checked: true })).toHaveCount(
        2,
      );
      await archived.click();
      const selection = () => new URL(page.url()).searchParams.getAll("statuses");
      await expect.poll(selection).toEqual(["open", "ready", "archived"]);
      const link = register
        .locator(`a[href$="/projects/${archivedId}"]`)
        .filter({ visible: true });
      await expect(link).toBeVisible();

      await statuses
        .getByRole("checkbox", { name: status.open, exact: true })
        .click();
      await expect.poll(selection).toEqual(["ready", "archived"]);
      await statuses.getByRole("button").click();
      await expect.poll(selection).toEqual(["open", "ready", "archived"]);
      await page.reload();
      await link.click();
      const detail = page.getByTestId("project-detail");
      await expect(detail).toHaveAttribute("data-project-id", archivedId);
      await expect(detail.getByTestId("project-status")).toHaveAttribute(
        "data-status",
        "archived",
      );
      await page.getByTestId("project-actions").click();
      await page.getByTestId("project-open-management").click();
      const panel = page.getByTestId("project-panel");
      await expect(panel.getByTestId("project-archive-notice")).toBeVisible();
      const setup = panel.getByTestId("setup-links");
      await setup.click();
      await expect(setup).toHaveAttribute("aria-expanded", "true");
      await expect(panel.getByTestId("assign-partner")).toHaveCount(0);
      await expect(panel.locator('input[type="email"]')).toHaveCount(0);
    } finally {
      await db.delete(projectsTable).where(eq(projectsTable.id, archivedId));
    }
  });

  test("prefetches Partner options on filtered and cursor deep links", async ({
    page,
  }) => {
    const [project] = await db
      .select()
      .from(projectsTable)
      .where(eq(projectsTable.id, fixture.projectId));
    if (!project) throw new Error("Project fixture is missing");
    const prefix = `Prefetch ${randomUUID()}`;
    const rows = Array.from({ length: 26 }, (_, index) => ({
      id: randomUUID(),
      organizationId: project.organizationId,
      name: `${prefix} ${String(index).padStart(2, "0")}`,
      startDate: new Date("2026-01-01T00:00:00.000Z"),
      endDate: new Date("2026-01-02T00:00:00.000Z"),
      location: "Berlin",
      country: "DE" as const,
    }));
    const requests: string[] = [];
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (path === "/api/rpc/projects/listHosted") requests.push(path);
    });
    try {
      await db.insert(projectsTable).values(rows);
      await db.insert(projectPartnerOrganizationsTable).values(
        rows.map((row) => ({
          id: randomUUID(),
          projectId: row.id,
          organizationId: fixture.partnerOrganizationId,
        })),
      );
      await page.goto(
        `/projects?scope=hosted&search=${encodeURIComponent(prefix)}&partnerOrganizationIds=${fixture.partnerOrganizationId}`,
      );
      await expect(page.locator("tbody tr[data-project-id]")).toHaveCount(25);
      await expect(page.getByTestId("project-partner-filter-menu")).toBeEnabled();
      expect(requests).toEqual([]);
      await page.getByTestId("next-project-page").click();
      await expect(page.locator("tbody tr[data-project-id]")).toHaveCount(1);
      await expect(page).toHaveURL((url) => url.searchParams.has("cursor"));
      requests.length = 0;
      await page.reload();
      await expect(page.locator("tbody tr[data-project-id]")).toHaveCount(1);
      await expect(page.getByTestId("project-partner-filter-menu")).toBeEnabled();
      expect(requests).toEqual([]);
    } finally {
      await db.delete(projectsTable).where(
        inArray(
          projectsTable.id,
          rows.map(({ id }) => id),
        ),
      );
    }
  });

  test("hydrates Projects, uses the real RPC route for URL state, and restores navigation state", async ({
    page,
  }) => {
    const rpcRequests: string[] = [];
    page.on("request", (request) => {
      if (isRPCRequest(request.url())) {
        rpcRequests.push(request.url());
      }
    });

    await page.goto("/projects");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(
      page.locator('[aria-label="Project list"][data-hydrated="true"]'),
    ).toBeVisible();
    // Red if server prefetch and client hydration diverge, causing an immediate RPC refetch.
    expect(rpcRequests).toHaveLength(0);

    const rpcResponse = page.waitForResponse((response) =>
      isRPCRequest(response.url()),
    );
    await page.getByTestId("project-search").fill("Cost Tracker E2E");
    await rpcResponse;
    await expect(page).toHaveURL(/search=Cost\+Tracker\+E2E/);
    await expect(
      page
        .locator(`a[href$="/projects/${fixture.projectId}"]`)
        .filter({ visible: true }),
    ).toBeVisible();
    // Red if nuqs no longer writes list state to the URL or bypasses /api/rpc.
    expect(rpcRequests.length).toBeGreaterThan(0);

    const filteredListURL = listURL(page.url());
    await page.reload();
    await expect(
      page.locator('[aria-label="Project list"][data-hydrated="true"]'),
    ).toBeVisible();
    await expect(page.getByTestId("project-search")).toHaveValue(
      "Cost Tracker E2E",
    );
    await expect(
      page
        .locator(`a[href$="/projects/${fixture.projectId}"]`)
        .filter({ visible: true }),
    ).toBeVisible();
    // Red if reloading loses the URL-backed state or its matching Project data.
    expect(listURL(page.url())).toBe(filteredListURL);

    await page
      .locator(`a[href$="/projects/${fixture.projectId}"]`)
      .filter({ visible: true })
      .click();
    await expect(page.getByTestId("project-workspace")).toHaveAttribute(
      "data-project-id",
      fixture.projectId,
    );
    const detailURL = page.url();
    await page.getByTestId("back-to-projects").click();
    // The breadcrumb returns to the Projects table itself; list state is not
    // carried through the detail page (no `returnTo` contract any more).
    await expect(page).toHaveURL(/\/projects$/);

    // No list state is carried back: the table opens unfiltered.
    await expect(page.getByTestId("project-search")).toHaveValue("");

    await page.goBack();
    await expect(page).toHaveURL(detailURL);
    await expect(page.getByTestId("project-workspace")).toHaveAttribute(
      "data-project-id",
      fixture.projectId,
    );
    await page.goForward();
    await expect(page).toHaveURL(/\/projects$/);
    await expect(
      page.locator('[aria-label="Project list"][data-hydrated="true"]'),
    ).toBeVisible();
    await expect(
      page
        .locator(`a[href$="/projects/${fixture.projectId}"]`)
        .filter({ visible: true }),
    ).toBeVisible();
  });

  test("filters from the first character and keeps focus, caret and draft through result refreshes", async ({
    page,
  }) => {
    await page.goto("/projects");
    await expect(
      page.locator('[aria-label="Project list"][data-hydrated="true"]'),
    ).toBeVisible();
    const projectLink = page
      .locator(`a[href$="/projects/${fixture.projectId}"]`)
      .filter({ visible: true });
    const search = page.getByTestId("project-search");
    await search.click();

    // A single character reaches the server; no two-/three-character gate.
    const oneCharacterRequest = page.waitForRequest(
      (request) =>
        isRPCRequest(request.url()) &&
        (request.postData() ?? "").includes('"search":"q"'),
    );
    await page.keyboard.type("q");
    await oneCharacterRequest;
    await expect(projectLink).toHaveCount(0);

    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.press("Backspace");
    const distinctive = fixture.name.slice(-8);
    for (const [index, character] of [...distinctive].entries()) {
      await page.keyboard.type(character);
      const typed = distinctive.slice(0, index + 1);
      // The debounce is observable through the URL; no fixed sleep needed.
      await expect(page).toHaveURL(
        (url) => url.searchParams.get("search") === typed,
      );
      expect(
        await search.evaluate((element: HTMLInputElement) => ({
          focused: document.activeElement === element,
          selectionEnd: element.selectionEnd,
          selectionStart: element.selectionStart,
          value: element.value,
        })),
      ).toEqual({
        focused: true,
        selectionEnd: index + 1,
        selectionStart: index + 1,
        value: typed,
      });
    }
    await expect(projectLink).toBeVisible();

    // Edit inside the term: focus and the caret survive the result refresh.
    await page.keyboard.press("Home");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    const edited = `${distinctive.slice(0, 2)}X${distinctive.slice(2)}`;
    await page.keyboard.type("X");
    // Wait for the settled list the edit produces, not only for the request:
    // the fixture no longer matches the edited term, so its disappearance is
    // the render that the caret must survive.
    await expect(projectLink).toHaveCount(0);
    expect(
      await search.evaluate((element: HTMLInputElement) => ({
        focused: document.activeElement === element,
        selectionStart: element.selectionStart,
        value: element.value,
      })),
    ).toEqual({ focused: true, selectionStart: 3, value: edited });
    // The URL keeps the typed case; the query layer lowercases for matching.
    await expect(page).toHaveURL(
      (url) => url.searchParams.get("search") === edited,
    );
    // The caret survives the refresh that the mid-string edit triggered.
    expect(
      await search.evaluate((element: HTMLInputElement) => ({
        focused: document.activeElement === element,
        selectionStart: element.selectionStart,
        value: element.value,
      })),
    ).toEqual({ focused: true, selectionStart: 3, value: edited });
  });

  test("renders protected Project routes through the Cost Tracker router and refreshes Partnerships", async ({
    page,
  }) => {
    await page.goto(`/projects/${fixture.projectId}`);
    await expect(page.getByTestId("project-workspace")).toHaveAttribute(
      "data-project-id",
      fixture.projectId,
    );

    await page.goto("/partners");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    const header = page.getByTestId("protected-page-header");
    await expect(header.getByTestId("new-setup-link")).toBeVisible();
    if (await header.getByTestId("page-actions-more").isVisible()) {
      const directAssignment = header.getByTestId("assign-organization");
      if (!(await directAssignment.isVisible())) {
        await header.getByTestId("page-actions-more").click();
      }
    }
    await page.getByTestId("assign-organization").click();
    const assignment = page.locator('[data-testid="organization-assignment"]');
    await assignment
      .getByTestId("hosted-project-picker")
      .getByTestId("entity-combobox-trigger")
      .click();
    await page
      .locator('[data-slot="popover-content"][data-open]')
      .getByTestId("entity-search")
      .fill(fixture.projectId);
    await page
      .locator('[data-slot="popover-content"][data-open]')
      .locator(`[role="option"][data-entity-id="${fixture.projectId}"]`)
      .click();

    await assignment
      .getByTestId("partner-organization-picker")
      .getByTestId("entity-combobox-trigger")
      .click();
    await page
      .locator('[data-slot="popover-content"][data-open]')
      .getByTestId("entity-search")
      .fill(fixture.partnerOrganizationId);
    await page
      .locator('[data-slot="popover-content"][data-open]')
      .locator(
        `[role="option"][data-entity-id="${fixture.partnerOrganizationId}"]`,
      )
      .click();

    const rpcResponse = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname ===
        "/api/rpc/projectPartnerships/assign",
    );
    await assignment.getByTestId("assign-partnership").click();
    const response = await rpcResponse;
    expect(response.ok()).toBe(true);
    const { json: partnership } = await response.json();
    expect(partnership).toMatchObject({
      id: expect.any(String),
      projectId: fixture.projectId,
      organizationId: fixture.partnerOrganizationId,
    });
    await expect(
      page
        .getByTestId(`partnership-project-${fixture.projectId}`)
        .getByTestId(`partnership-row-${partnership.id}`),
    ).toBeVisible();

    await page.goto(`/projects?search=${encodeURIComponent(fixture.name)}`);
    await expect(page.getByTestId("project-list")).toHaveAttribute(
      "data-hydrated",
      "true",
    );
    const advancedFilters = page.getByTestId("project-advanced-filters");
    await expect(page.getByTestId("project-partner-filter-menu")).toBeHidden();
    await advancedFilters.locator("summary").click();
    await expect(
      advancedFilters.getByTestId("project-partner-filter-menu"),
    ).toBeVisible();
    await expect(
      advancedFilters.getByTestId("project-partner-filter-menu"),
    ).toBeEnabled();
    await advancedFilters.getByTestId("project-partner-filter-menu").click();
    await page
      .getByTestId(`project-partner-filter-${fixture.partnerOrganizationId}`)
      .click();
    const otherPartner = page
      .locator(
        `[role="menuitemcheckbox"][data-testid^="project-partner-filter-"]:not([data-testid="project-partner-filter-${fixture.partnerOrganizationId}"])`,
      )
      .first();
    await expect(otherPartner).toBeVisible();
    const otherPartnerId = (await otherPartner.getAttribute(
      "data-testid",
    ))!.replace("project-partner-filter-", "");
    await otherPartner.click();
    await expect(otherPartner).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("Escape");
    await expect
      .poll(() =>
        new URL(page.url()).searchParams.getAll("partnerOrganizationIds").sort(),
      )
      .toEqual([fixture.partnerOrganizationId, otherPartnerId].sort());
    await expect(
      page
        .locator(`a[href$="/projects/${fixture.projectId}"]`)
        .filter({ visible: true }),
    ).toBeVisible();
    await page.reload();
    await expect(page.getByTestId("project-list")).toHaveAttribute(
      "data-hydrated",
      "true",
    );
    await expect(advancedFilters).toHaveAttribute("open", "");
    await expect(
      advancedFilters.getByTestId("project-partner-filter-menu"),
    ).toBeEnabled();
    await advancedFilters.getByTestId("project-partner-filter-menu").click();
    await expect(
      advancedFilters.getByTestId("project-partner-filter-menu"),
    ).toHaveAttribute("aria-expanded", "true");
    await expect(
      page.getByTestId(`project-partner-filter-${fixture.partnerOrganizationId}`),
    ).toHaveAttribute("aria-checked", "true");
    await page.getByTestId("project-partner-filter-reset").click();
    await expect
      .poll(() => new URL(page.url()).searchParams.has("partnerOrganizationIds"))
      .toBe(false);

    const dashboardResponse = await page.goto("/dashboard");
    // Red if the intentionally absent pre-release dashboard route is restored.
    expect(dashboardResponse?.status()).toBe(404);
  });
});
