import { ORGANIZATION_ROLES } from "@greendex/auth/permissions";
import { db } from "@greendex/database";
import { projectsTable } from "@greendex/database/schema";
import { expect, test } from "@playwright/test";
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

  test("does not create a Project after another tab switches the active Organization", async ({
    page,
    context,
  }) => {
    const fixture = new PartnersWorkspaceFixture();
    const name = `Stale Organization Project ${fixture.suffix}`;
    const switcher = await context.newPage();
    try {
      await fixture.setup();
      const other = await fixture.addOrganization("Second Organization");
      await fixture.addMembership(other.id, ORGANIZATION_ROLES.OrganizationOwner);
      await fixture.signIn(page);
      await page.goto("/en-GB/app/projects?panel=new");
      const form = page.getByTestId("spa-create-project-form");
      const submit = form.getByTestId("spa-create-project");
      await expect(submit).toBeEnabled();
      await form.getByTestId("spa-project-create-name").fill(name);
      await form.getByTestId("spa-project-create-location").fill("Berlin");
      await selectSpaCountry(
        form.getByTestId("spa-project-create-country"),
        "DE",
      );
      await fillSpaDate(
        form.getByTestId("spa-project-create-start"),
        "01/04/2027",
      );
      await fillSpaDate(form.getByTestId("spa-project-create-end"), "03/04/2027");

      await switcher.goto("/en-GB/app/organization");
      await switcher.getByTestId("spa-organization-switcher").click();
      await switcher.getByTestId(`spa-switch-organization-${other.id}`).click();
      await expect(
        switcher.getByTestId("spa-organization-saved-name"),
      ).toHaveAttribute("data-value", other.name);
      await expect(form.getByTestId("spa-project-create-name")).toHaveValue(name);

      const response = page.waitForResponse(
        (reply) => new URL(reply.url()).pathname === "/api/rpc/projects/create",
      );
      await submit.click();
      const write = await response;
      const created = await db
        .select({ organizationId: projectsTable.organizationId })
        .from(projectsTable)
        .where(eq(projectsTable.name, name));
      expect(
        created.map(({ organizationId }) => organizationId === other.id),
      ).toEqual([]);
      expect(write.status()).toBe(409);
      await expect(page.getByTestId("spa-notification")).toHaveAttribute(
        "data-notification-type",
        "error",
      );
      await expect(form.getByTestId("spa-project-create-name")).toHaveValue(name);
      await expect(submit).toBeEnabled();
    } finally {
      await switcher.close();
      await db.delete(projectsTable).where(eq(projectsTable.name, name));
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
