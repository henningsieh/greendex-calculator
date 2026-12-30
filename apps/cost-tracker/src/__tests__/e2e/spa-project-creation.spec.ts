import { ORGANIZATION_ROLES } from "@greendex/auth/permissions";
import { db } from "@greendex/database";
import {
  hostProjectAssignmentsTable,
  projectsTable,
} from "@greendex/database/schema";
import { expect, test, type Locator } from "@playwright/test";
import { eq } from "drizzle-orm";

import { selectSpaCountry } from "./fixtures/country-selector";
import { fillSpaDate } from "./fixtures/date-picker";
import { PartnersWorkspaceFixture } from "./fixtures/partners-workspace";

type CreationWrite = {
  expectedOrganizationId?: string;
  operationId?: string;
};

async function fillCreationForm(form: Locator, name: string) {
  await form.getByTestId("spa-project-create-name").fill(name);
  await form.getByTestId("spa-project-create-location").fill("Berlin");
  await selectSpaCountry(form.getByTestId("spa-project-create-country"), "DE");
  await fillSpaDate(form.getByTestId("spa-project-create-start"), "01/04/2027");
  await fillSpaDate(form.getByTestId("spa-project-create-end"), "03/04/2027");
}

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
      const writes: CreationWrite[] = [];
      let rejectRequest!: () => void;
      const hold = new Promise<void>((resolve) => {
        rejectRequest = resolve;
      });
      await page.route(endpoint, async (route) => {
        requests += 1;
        writes.push(
          (route.request().postDataJSON() as { json: CreationWrite }).json,
        );
        if (requests === 1) {
          await hold;
          const committed = await route.fetch();
          expect(committed.status()).toBe(200);
          await route.abort();
          return;
        }
        await route.continue();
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

      await page.getByTestId("spa-notification").getByRole("button").click();
      await submit.click();
      await expect(page).toHaveURL(/\/en-GB\/app\/projects\/[^/?]+$/);
      const projectId = new URL(page.url()).pathname.split("/").at(-1);
      if (!projectId) throw new Error("Project navigation did not expose an ID");
      await expect(page.getByTestId("project-panel")).toBeVisible();
      await expect(page.getByTestId("manage-tab")).toHaveAttribute(
        "aria-selected",
        "true",
      );
      await expect(page.getByTestId("project-detail")).toBeVisible();
      expect(requests).toBe(2);
      expect(writes[0]).toMatchObject({
        expectedOrganizationId: fixture.hostId,
        operationId: expect.any(String),
      });
      expect(writes[1]).toMatchObject({
        expectedOrganizationId: fixture.hostId,
        operationId: writes[0]?.operationId,
      });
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
      expect(
        await db
          .select({ userId: hostProjectAssignmentsTable.userId })
          .from(hostProjectAssignmentsTable)
          .where(eq(hostProjectAssignmentsTable.projectId, projectId)),
      ).toEqual([{ userId: fixture.userId }]);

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

  test("keeps edits on a committed-loss conflict and rotates the operation after reopening", async ({
    page,
  }) => {
    const fixture = new PartnersWorkspaceFixture();
    const projectName = `Conflict SPA Project ${fixture.suffix}`;
    const endpoint = "**/api/rpc/projects/create";
    const writes: CreationWrite[] = [];
    try {
      await fixture.setup();
      await fixture.signIn(page);
      await page.goto("/en-GB/app/projects?panel=new");
      const form = page.getByTestId("spa-create-project-form");
      const submit = form.getByTestId("spa-create-project");
      await fillCreationForm(form, projectName);
      await page.route(endpoint, async (route) => {
        writes.push(
          (route.request().postDataJSON() as { json: CreationWrite }).json,
        );
        if (writes.length === 1) {
          const committed = await route.fetch();
          expect(committed.status()).toBe(200);
          await route.abort();
        } else if (writes.length === 2) {
          await route.continue();
        } else {
          await route.abort();
        }
      });

      await submit.click();
      await expect(page.getByTestId("spa-notification")).toHaveAttribute(
        "data-notification-type",
        "error",
      );
      await expect(submit).toBeEnabled();
      const [committed] = await db
        .select({ id: projectsTable.id })
        .from(projectsTable)
        .where(eq(projectsTable.organizationId, fixture.hostId));
      if (!committed)
        throw new Error("The lost response did not commit a Project");
      await page.getByTestId("spa-notification").getByRole("button").click();
      await expect(page.getByTestId("spa-notification")).toHaveCount(0);

      const editedName = `${projectName} edited`;
      await form.getByTestId("spa-project-create-name").fill(editedName);
      const conflictResponse = page.waitForResponse(
        (response) =>
          new URL(response.url()).pathname === "/api/rpc/projects/create" &&
          response.status() === 409,
      );
      const hostedInvalidated = page.waitForRequest(
        (request) =>
          new URL(request.url()).pathname === "/api/rpc/projects/listHosted",
      );
      await submit.click();
      const conflict = await conflictResponse;
      expect(await conflict.json()).toMatchObject({
        json: { data: { reason: "PROJECT_CREATION_CONFLICT" } },
      });
      await hostedInvalidated;
      await expect(page.getByTestId("spa-notification")).toHaveAttribute(
        "data-notification-type",
        "error",
      );
      await expect(form.getByTestId("spa-project-create-name")).toHaveValue(
        editedName,
      );
      await expect(submit).toBeEnabled();
      expect(writes).toHaveLength(2);
      expect(writes[0]?.operationId).toEqual(expect.any(String));
      expect(writes[1]?.operationId).toBe(writes[0]?.operationId);
      expect(writes[1]?.expectedOrganizationId).toBe(fixture.hostId);
      expect(
        await db
          .select({ id: projectsTable.id, name: projectsTable.name })
          .from(projectsTable)
          .where(eq(projectsTable.organizationId, fixture.hostId)),
      ).toEqual([{ id: committed.id, name: projectName }]);
      expect(
        await db
          .select({ userId: hostProjectAssignmentsTable.userId })
          .from(hostProjectAssignmentsTable)
          .where(eq(hostProjectAssignmentsTable.projectId, committed.id)),
      ).toEqual([{ userId: fixture.userId }]);

      await page.getByTestId("spa-notification").getByRole("button").click();
      await expect(page.getByTestId("spa-notification")).toHaveCount(0);
      await form.getByTestId("spa-cancel-project").click();
      await expect(page).not.toHaveURL(/[?&]panel=new(?:&|$)/);
      await expect(
        page
          .getByTestId("projects-index")
          .locator(`[data-project-id="${committed.id}"]`)
          .filter({ visible: true }),
      ).toBeVisible();
      await page.getByTestId("spa-new-project").click();
      await expect(form).toBeVisible();
      await fillCreationForm(form, `${projectName} reopened`);
      await submit.click();
      await expect.poll(() => writes.length).toBe(3);
      expect(writes[2]?.operationId).not.toBe(writes[0]?.operationId);
      expect(writes[2]?.expectedOrganizationId).toBe(fixture.hostId);
      expect(
        await db
          .select({ id: projectsTable.id })
          .from(projectsTable)
          .where(eq(projectsTable.organizationId, fixture.hostId)),
      ).toEqual([{ id: committed.id }]);
    } finally {
      await page.unroute(endpoint);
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
