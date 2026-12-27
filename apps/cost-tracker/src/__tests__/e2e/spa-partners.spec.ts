import {
  ORGANIZATION_ROLES,
  type OrganizationRole,
} from "@greendex/auth/permissions";
import type { Locator, Page } from "@playwright/test";

import {
  expect,
  expectPrivateURL,
  hrefPattern,
  test,
} from "./fixtures/artifact-privacy";
import { PartnersWorkspaceFixture } from "./fixtures/partners-workspace";

const root = "/app/partners";
const firstDate = new Date("2026-04-04T00:00:00.000Z");
const secondDate = new Date("2026-05-05T00:00:00.000Z");

const record = (id: string) => `${root}/${id}`;
const partnerRow = (page: Page, id: string) =>
  page.getByTestId(`partner-row-${id}`);
const inviteRow = (page: Page, id: string) =>
  page.getByTestId(`invitation-row-${id}`);
const panel = (page: Page) => page.locator('[data-shell-region="panel"]');
const results = (page: Page) => page.getByTestId("partners-result-count");
const inbox = (page: Page) => page.getByTestId("partners-inbox");
const details = (page: Page) => page.getByTestId("invitation-details");
const filter = (page: Page, status: string) =>
  page.getByTestId(`invitation-filter-${status}`);

async function openPanel(page: Page) {
  const opener = page.getByTestId("shell-panel-open").filter({ visible: true });
  await expect(
    opener.or(panel(page).filter({ visible: true })).first(),
  ).toBeVisible();
  if (await opener.isVisible()) await opener.click();
  await expect(panel(page)).toBeVisible();
}

async function expectProfile(
  page: Page,
  id: string,
  projectCount: number,
  earliest?: Date,
) {
  const profile = page.getByTestId("partner-profile");
  await expect(profile).toHaveAttribute("data-organization-id", id);
  await expect(profile).toHaveAttribute(
    "data-project-count",
    String(projectCount),
  );
  if (earliest) {
    await expect(profile).toHaveAttribute(
      "data-earliest-assignment",
      earliest.toISOString(),
    );
  }
  return profile;
}

async function expectFixtureValues(locator: Locator, ...values: string[]) {
  await expect(locator).toBeVisible();
  await expect
    .poll(() =>
      locator.evaluate((element, expected) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        const rendered = range.toString();
        return expected.every((value) => rendered.includes(value));
      }, values),
    )
    .toBe(true);
}

async function expectInvitation(
  row: Locator,
  status: string,
  invitation: { email: string; expiresAt: Date },
  projectName: string,
) {
  await expect(row).toHaveAttribute("data-status", status);
  await expectFixtureValues(row, invitation.email, projectName);
  await expect(row.locator("time")).toHaveAttribute(
    "datetime",
    new RegExp(`^${invitation.expiresAt.toISOString().slice(0, 10)}(?:T.*)?$`),
  );
}

async function switchOrganization(page: Page, id: string) {
  // Use the real Organization switcher in a second tab to keep the tested route
  // and its panel selection intact until that tab next loads under the new scope.
  const switcher = await page.context().newPage();
  try {
    await switcher.goto("/app/organization");
    const trigger = switcher.getByTestId("spa-organization-switcher");
    await trigger.click();
    const option = switcher.getByTestId(`spa-switch-organization-${id}`);
    await Promise.all([
      switcher.waitForEvent(
        "framenavigated",
        (frame) => frame === switcher.mainFrame(),
      ),
      option.click(),
    ]);
    await trigger.click();
    await expect(option).toHaveAttribute("aria-checked", "true");
  } finally {
    await switcher.close();
  }
}

test("the seed Organization Owner opens the Partners inbox from the sidebar", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/app");

  const destination = page.getByTestId("destination-partners");
  await expect(destination).toHaveAttribute("href", hrefPattern("/app/partners"));
  await destination.click();
  await expect(page.getByTestId("partners-inbox")).toBeVisible();
  await expect(destination).toHaveAttribute("aria-current", "page");
  await expect(page.getByTestId("partners-search")).toBeVisible();
});

const workspaceTest = test.extend<{
  role: OrganizationRole;
  workspace: PartnersWorkspaceFixture;
}>({
  role: [ORGANIZATION_ROLES.OrganizationOwner, { option: true }],
  workspace: async ({ role }, provide) => {
    const workspace = new PartnersWorkspaceFixture();
    try {
      await workspace.setup(role);
      await provide(workspace);
    } finally {
      await workspace.teardown();
    }
  },
});

workspaceTest.describe("with a disposable Hosting Organization", () => {
  workspaceTest.use({
    storageState: { cookies: [], origins: [] },
    viewport: { width: 1440, height: 900 },
  });

  workspaceTest.describe("Organization Admin", () => {
    workspaceTest.use({ role: ORGANIZATION_ROLES.OrganizationAdmin });

    workspaceTest(
      "sees open invitations first and can inspect each status filter",
      async ({ page, workspace }) => {
        const project = await workspace.addProject("Invitation filters");
        const statuses = ["open", "used", "expired", "closed"] as const;
        const invitations = [];
        for (const status of statuses) {
          invitations.push({
            status,
            ...(await workspace.addInvitation(project.id, status)),
          });
        }
        await workspace.signIn(page);
        await page.goto("/app");
        await page.getByTestId("destination-partners").click();
        await expect(inbox(page)).toBeVisible();
        await expect(page.getByTestId("partners-network-empty")).toBeVisible();

        for (const invitation of invitations) {
          if (invitation.status !== "open")
            await filter(page, invitation.status).click();
          await expectInvitation(
            inviteRow(page, invitation.id),
            invitation.status,
            invitation,
            project.name,
          );
          for (const other of invitations) {
            if (other.id !== invitation.id)
              await expect(inviteRow(page, other.id)).toHaveCount(0);
          }
        }
        await expect(results(page)).toHaveAttribute("data-count", "0");
      },
    );
  });

  workspaceTest.describe("assigned Project Coordinator", () => {
    workspaceTest.use({ role: ORGANIZATION_ROLES.ProjectCoordinator });

    workspaceTest(
      "can still open assigned Project tools but cannot open Partners directly",
      async ({ page, workspace }) => {
        const project = await workspace.addProject("Assigned Project");
        await workspace.assignCoordinator(project.id);
        const partner = await workspace.addOrganization(
          "Coordinator Project Partner",
        );
        await workspace.addAssignment(project.id, partner.id, firstDate);
        await workspace.addParticipation(project.id, partner.id);
        const invitation = await workspace.addInvitation(project.id, "open");
        await workspace.signIn(page);
        await page.goto(`/app/projects/${project.id}?panel=people`);
        await expect(page.getByTestId("project-detail")).toHaveAttribute(
          "data-project-id",
          project.id,
        );
        await expect(page.getByTestId("people-tab")).toHaveAttribute(
          "aria-selected",
          "true",
        );
        const peopleSearch = page
          .getByTestId("people-search")
          .filter({ visible: true });
        await peopleSearch.fill("referenced participation");
        await expect(page.getByTestId("host-person")).toBeVisible();
        await peopleSearch.fill("unmatched-e2e");
        await expect(page.getByTestId("host-person")).toBeHidden();
        await expect(page.getByTestId("destination-partners")).toHaveCount(0);

        for (const path of [root, record(partner.id)]) {
          await page.goto(path);
          await expect(page.getByTestId("partners-denied")).toBeVisible();
          await expect(page.getByTestId("destination-partners")).toHaveCount(0);
          await expect(page.getByTestId("partners-search")).toHaveCount(0);
          await expect(page.getByTestId("partner-profile")).toHaveCount(0);
          await expect(inviteRow(page, invitation.id)).toHaveCount(0);
          await expect(page.getByTestId("shell-panel-open")).toHaveCount(0);
        }
      },
    );
  });

  workspaceTest(
    "groups same-name Partners, searches Project names, and opens an archived-only record",
    async ({ page, workspace }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      const active = await workspace.addOrganization("Matched Network", "DE");
      const archived = await workspace.addOrganization("Matched Network", "FR");
      const unassigned = await workspace.addOrganization("Unassigned Network");
      const first = await workspace.addProject("Jade Project");
      const second = await workspace.addProject("Cobalt Project");
      const old = await workspace.addProject("Amber Project", { archived: true });
      await workspace.addAssignment(first.id, active.id, firstDate);
      await workspace.addAssignment(second.id, active.id, secondDate);
      await workspace.addAssignment(old.id, archived.id, firstDate);
      await workspace.signIn(page);
      await page.goto(root);
      const search = page.getByTestId("partners-search");
      await expect(results(page)).toHaveAttribute("data-count", "2");
      await expect(partnerRow(page, active.id)).toHaveAttribute(
        "data-project-count",
        "2",
      );
      await expect(partnerRow(page, archived.id)).toHaveAttribute(
        "data-project-count",
        "1",
      );
      await expect(
        partnerRow(page, active.id).locator('[data-country="DE"]'),
      ).toBeVisible();
      await expect(
        partnerRow(page, archived.id).locator('[data-country="FR"]'),
      ).toBeVisible();
      await expect(partnerRow(page, unassigned.id)).toHaveCount(0);
      await expectFixtureValues(partnerRow(page, active.id), active.name);
      await expectFixtureValues(partnerRow(page, archived.id), archived.name);

      await search.fill("matched network");
      await expect(results(page)).toHaveAttribute("data-count", "2");
      await search.fill("unmatched-e2e");
      await expect(results(page)).toHaveAttribute("data-count", "0");
      await expect(page.getByTestId("partners-no-results")).toBeVisible();
      await expect(page.getByTestId("partners-network-empty")).toHaveCount(0);
      await search.fill("cobalt project");
      await expect(results(page)).toHaveAttribute("data-count", "1");
      await expect(partnerRow(page, active.id)).toHaveAttribute(
        "data-project-count",
        "2",
      );
      await expect(partnerRow(page, archived.id)).toHaveCount(0);
      await partnerRow(page, active.id).click();
      await expectPrivateURL(page, record(active.id));
      const activeProfile = await expectProfile(page, active.id, 2, firstDate);
      await expectFixtureValues(
        activeProfile,
        active.name,
        first.name,
        second.name,
      );
      for (const [project, date] of [
        [first, firstDate],
        [second, secondDate],
      ] as const) {
        const link = page.getByTestId(`partner-project-${project.id}`);
        await expect(link).toHaveAttribute(
          "data-assigned-at",
          date.toISOString(),
        );
      }
      await expect(partnerRow(page, active.id)).toHaveAttribute(
        "aria-current",
        "page",
      );
      await expect(activeProfile.locator('[data-country="DE"]')).toBeVisible();
      await page.reload();
      await expectProfile(page, active.id, 2, firstDate);

      await page.getByTestId("partners-back").click();
      await expectPrivateURL(page, root);
      await expect(inbox(page)).toBeVisible();
      await expect(activeProfile).toBeHidden();
      await search.fill("amber project");
      await expect(results(page)).toHaveAttribute("data-count", "1");
      await partnerRow(page, archived.id).click();
      const archivedProfile = await expectProfile(
        page,
        archived.id,
        1,
        firstDate,
      );
      await expect(archivedProfile.locator('[data-country="FR"]')).toBeVisible();
      await expect(archivedProfile.getByTestId("project-status")).toHaveAttribute(
        "data-status",
        "archived",
      );
      const projectLink = page.getByTestId(`partner-project-${old.id}`);
      await expect(projectLink).toHaveAttribute(
        "data-assigned-at",
        firstDate.toISOString(),
      );
      await expect(projectLink).toHaveAttribute(
        "href",
        hrefPattern(`/app/projects/${old.id}`),
      );
      await openPanel(page);
      await expect(page.getByTestId(`remove-partner-${old.id}`)).toHaveCount(0);
      await projectLink.click();
      await expect(page.getByTestId("project-detail")).toHaveAttribute(
        "data-project-id",
        old.id,
      );
      await expect(archivedProfile).toBeHidden();
      await expect(search).toBeHidden();

      for (const id of [unassigned.id, workspace.suffix]) {
        await page.goto(record(id));
        await expect(page.getByTestId("partner-unavailable")).toBeVisible();
        await expect(page.getByTestId("partner-profile")).toHaveCount(0);
        await expect(
          page.getByTestId(/^(invitation-details|remove-partner-)/),
        ).toHaveCount(0);
      }
    },
  );

  workspaceTest(
    "assigns an Organization outside the network, then keeps it locked on its record",
    async ({ page, workspace }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      const partner = await workspace.addOrganization("De Novo Organization");
      const first = await workspace.addProject("First hosted assignment");
      const second = await workspace.addProject("Second hosted assignment");
      const archive = await workspace.addProject("Archived assignment", {
        archived: true,
      });
      await workspace.signIn(page);
      await page.goto(root);
      await expect(page.getByTestId("partners-network-empty")).toBeVisible();
      await expect(page.getByTestId("partners-no-results")).toHaveCount(0);
      await expect(results(page)).toHaveAttribute("data-count", "0");

      await openPanel(page);
      const assign = page.getByTestId("partners-assign-toggle");
      await expect(assign).toHaveAttribute("aria-expanded", "false");
      await expect(page.getByTestId("partners-invite-toggle")).toHaveAttribute(
        "aria-expanded",
        "false",
      );
      await assign.press("Enter");
      const projectPicker = page.getByTestId("assign-project");
      await projectPicker.click();
      await page.getByTestId(`assign-project-${first.id}`).click();
      await page.getByTestId("assign-search").fill("de novo organization");
      await page.getByTestId(`assign-organization-${partner.id}`).click();
      const row = partnerRow(page, partner.id);
      await expect(row).toHaveAttribute("data-project-count", "1");
      await expect(results(page)).toHaveAttribute("data-count", "1");

      await row.click();
      await expectProfile(page, partner.id, 1);
      await openPanel(page);
      const collapsedAssign = assign.and(page.locator('[aria-expanded="false"]'));
      await expect(
        projectPicker
          .filter({ visible: true })
          .or(collapsedAssign.filter({ visible: true })),
      ).toBeVisible();
      if (await collapsedAssign.isVisible()) await collapsedAssign.click();
      await expect(page.getByTestId("assign-search")).toBeHidden();
      await projectPicker.click();
      await expect(page.getByTestId(`assign-project-${second.id}`)).toBeVisible();
      await expect(page.getByTestId(`assign-project-${first.id}`)).toHaveCount(0);
      await expect(page.getByTestId(`assign-project-${archive.id}`)).toHaveCount(
        0,
      );
      await page.getByTestId(`assign-project-${second.id}`).click();
      await page.getByTestId("assign-submit").click();
      await expectProfile(page, partner.id, 2);
      await expect(row).toHaveAttribute("data-project-count", "2");
      await expect(page.getByTestId(`partner-project-${first.id}`)).toBeVisible();
      await expect(
        page.getByTestId(`partner-project-${second.id}`),
      ).toBeVisible();
      await page.getByTestId("shell-panel-close").press("Enter");
      await expect(page.getByTestId("shell-panel-open")).toBeFocused();
    },
  );

  workspaceTest(
    "cancels a removal, then removes the earliest and last assignments",
    async ({ page, workspace }) => {
      const partner = await workspace.addOrganization("Removable Organization");
      const first = await workspace.addProject("Earlier assignment");
      const last = await workspace.addProject("Later assignment");
      await workspace.addAssignment(first.id, partner.id, firstDate);
      await workspace.addAssignment(last.id, partner.id, secondDate);
      await workspace.signIn(page);
      await page.goto(record(partner.id));
      await expectProfile(page, partner.id, 2, firstDate);
      await openPanel(page);
      const removeFirst = page.getByTestId(`remove-partner-${first.id}`);
      const removeLast = page.getByTestId(`remove-partner-${last.id}`);
      const dialog = page
        .getByRole("dialog")
        .filter({ has: page.getByTestId("confirm-dialog-execute") });
      await removeFirst.press("Enter");
      await expectFixtureValues(dialog, partner.name, first.name);
      await expect(removeFirst).not.toBeFocused();
      await dialog.getByTestId("confirm-dialog-cancel").press("Enter");
      await expect(removeFirst).toBeFocused();
      await expectProfile(page, partner.id, 2, firstDate);

      await removeFirst.click();
      await dialog.getByTestId("confirm-dialog-execute").click();
      await expectPrivateURL(page, record(partner.id));
      await expectProfile(page, partner.id, 1, secondDate);
      await expect(page.getByTestId(`partner-project-${first.id}`)).toHaveCount(
        0,
      );
      await expect(page.getByTestId(`partner-project-${last.id}`)).toBeVisible();
      await expect(removeFirst).toHaveCount(0);
      await removeLast.click();
      await dialog.getByTestId("confirm-dialog-execute").click();
      await expectPrivateURL(page, root);
      await expect(inbox(page)).toBeVisible();
      await expect(page.getByTestId("partner-profile")).toHaveCount(0);
      await expect(partnerRow(page, partner.id)).toHaveCount(0);

      // The Organization still exists even though it no longer has a Partnership.
      await openPanel(page);
      await page.getByTestId("partners-assign-toggle").click();
      await page.getByTestId("assign-project").click();
      await page.getByTestId(`assign-project-${last.id}`).click();
      await page.getByTestId("assign-search").fill("removable organization");
      await expect(
        page.getByTestId(`assign-organization-${partner.id}`),
      ).toBeVisible();
      await page.goto(record(partner.id));
      await expect(page.getByTestId("partner-unavailable")).toBeVisible();
      await expect(
        page.getByTestId(/^(partner-profile|remove-partner-)/),
      ).toHaveCount(0);
    },
  );

  for (const change of ["adds", "removes"] as const) {
    workspaceTest(
      `refreshes the selected Partner when another writer ${change} an assignment during confirmation`,
      async ({ page, workspace }) => {
        const partner = await workspace.addOrganization("Concurrent Partner");
        const first = await workspace.addProject("Selected Project");
        const second = await workspace.addProject("Concurrent Project");
        await workspace.addAssignment(first.id, partner.id, firstDate);
        if (change === "removes") {
          await workspace.addAssignment(second.id, partner.id, secondDate);
        }
        await workspace.signIn(page);
        await page.goto(record(partner.id));
        await expectProfile(
          page,
          partner.id,
          change === "adds" ? 1 : 2,
          firstDate,
        );
        await openPanel(page);
        await page.getByTestId(`remove-partner-${first.id}`).click();
        const confirm = page.getByTestId("confirm-dialog-execute");
        await expect(confirm).toBeVisible();
        if (change === "adds") {
          await workspace.addAssignment(second.id, partner.id, secondDate);
        } else {
          await workspace.removeAssignment(second.id, partner.id);
        }
        await confirm.click();

        if (change === "adds") {
          await expectProfile(page, partner.id, 1, secondDate);
          await expectPrivateURL(page, record(partner.id));
          await expect(
            page.getByTestId(`partner-project-${second.id}`),
          ).toBeVisible();
          await expect(
            panel(page).getByRole("heading", { level: 3 }),
          ).toBeFocused();
        } else {
          await expectPrivateURL(page, root);
          await expect(inbox(page)).toBeVisible();
          await expect(partnerRow(page, partner.id)).toHaveCount(0);
        }
        expect(await workspace.assignedProjects(partner.id)).toEqual(
          change === "adds" ? [{ projectId: second.id }] : [],
        );
      },
    );
  }

  workspaceTest(
    "refuses removal when a Participation represents the Partner",
    async ({ page, workspace }) => {
      const partner = await workspace.addOrganization("Referenced Organization");
      const project = await workspace.addProject("Referenced assignment");
      await workspace.addAssignment(project.id, partner.id, firstDate);
      await workspace.addParticipation(project.id, partner.id);
      await workspace.signIn(page);
      await page.goto(record(partner.id));
      await expectProfile(page, partner.id, 1, firstDate);
      await openPanel(page);
      const remove = page.getByTestId(`remove-partner-${project.id}`);
      await remove.click();
      const [refusal] = await Promise.all([
        page.waitForResponse("**/api/rpc/projectPartnerships/remove"),
        page.getByTestId("confirm-dialog-execute").click(),
      ]);
      expect(refusal.status()).toBe(409);
      await expect(
        page
          .getByTestId("spa-notification")
          .and(page.locator('[data-notification-type="error"]')),
      ).toBeVisible();
      await expectPrivateURL(page, record(partner.id));
      await expect(remove).toBeFocused();
      await page.reload();
      await expectProfile(page, partner.id, 1, firstDate);
      await expect(
        page.getByTestId(`partner-project-${project.id}`),
      ).toBeVisible();
    },
  );

  workspaceTest(
    "inspects and closes one invitation while leaving the other open",
    async ({ page, workspace }) => {
      const project = await workspace.addProject("Invitation closure");
      const target = await workspace.addInvitation(project.id, "open", "target");
      const sibling = await workspace.addInvitation(
        project.id,
        "open",
        "sibling",
      );
      const archived = await workspace.addProject("Archived invitation", {
        archived: true,
      });
      const archivedInvite = await workspace.addInvitation(archived.id, "open");
      await workspace.signIn(page);
      await page.goto(root);
      const targetRow = inviteRow(page, target.id);
      await expect(targetRow).toBeVisible();
      await targetRow.press("Enter");
      await expectInvitation(details(page), "open", target, project.name);
      await expect(page.getByTestId("close-invitation")).toBeEnabled();
      await page.getByTestId("shell-panel-close").press("Enter");
      await expect(targetRow).toBeFocused();
      await targetRow.press("Enter");
      await expect(details(page)).toBeVisible();
      await page.getByTestId("close-invitation").click();
      await expect(targetRow).toHaveCount(0);
      await expect(details(page)).toBeHidden();
      await expect(inviteRow(page, sibling.id)).toHaveAttribute(
        "data-status",
        "open",
      );
      await expect
        .poll(() =>
          inbox(page).evaluate((element) =>
            element.contains(document.activeElement),
          ),
        )
        .toBe(true);

      await filter(page, "closed").click();
      await targetRow.click();
      await expectInvitation(details(page), "closed", target, project.name);
      await expect(page.getByTestId("close-invitation")).toBeHidden();
      await filter(page, "open").click();
      await inviteRow(page, archivedInvite.id).click();
      await expectInvitation(
        details(page),
        "open",
        archivedInvite,
        archived.name,
      );
      await expect(page.getByTestId("close-invitation")).toBeHidden();
      await expect(page.getByTestId("fresh-invitation")).toHaveCount(0);
    },
  );

  async function showInvitationForm(page: Page) {
    await openPanel(page);
    const toggle = page.getByTestId("partners-invite-toggle");
    await expect(toggle).toBeVisible();
    if ((await toggle.getAttribute("aria-expanded")) === "false")
      await toggle.click();
    await expect(page.getByTestId("invite-email")).toBeVisible();
  }

  async function fillInvitation(page: Page, projectId: string, email: string) {
    await page.getByTestId("invite-project").click();
    await page.getByTestId(`invite-project-${projectId}`).click();
    await page.getByTestId("invite-email").fill(email);
  }

  async function copyFreshInvitation(page: Page) {
    await expect
      .poll(() =>
        page.evaluate(() => {
          const field = document.querySelector(
            '[data-testid="fresh-invitation"] input',
          );
          return (
            field instanceof HTMLInputElement &&
            field.readOnly &&
            URL.canParse(field.value) &&
            /\/setup-links\/[^/]+$/.test(new URL(field.value).pathname) &&
            !!new URL(field.value).searchParams.get("secret")
          );
        }),
      )
      .toBe(true);

    await page.getByTestId("fresh-invitation").getByRole("button").click();
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const field = document.querySelector(
            '[data-testid="fresh-invitation"] input',
          );
          return (
            field instanceof HTMLInputElement &&
            (await navigator.clipboard.readText()) === field.value
          );
        }),
      )
      .toBe(true);

    const id = await page.evaluate(async () =>
      new URL(await navigator.clipboard.readText()).pathname.split("/").at(-1),
    );
    if (!id) throw new Error("Copied setup link has no invitation ID");
    return id;
  }

  async function expectNoPrivateLink(page: Page) {
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const copied = await navigator.clipboard.readText();
          const secret =
            URL.canParse(copied) && new URL(copied).searchParams.get("secret");
          return (
            !!secret &&
            !document.querySelector('[data-testid="fresh-invitation"]') &&
            ![
              location.href,
              document.documentElement.outerHTML,
              document.cookie,
              JSON.stringify(history.state ?? null),
              ...Object.values(localStorage),
              ...Object.values(sessionStorage),
              ...Array.from(
                document.querySelectorAll("input"),
                (input) => input.value,
              ),
            ].some((entry) => entry.includes(secret))
          );
        }),
      )
      .toBe(true);
  }

  workspaceTest(
    "creates and copies a fresh setup link without recovering it after reload or leaving",
    async ({ page, workspace }) => {
      const project = await workspace.addProject("Invited Project");
      const archived = await workspace.addProject("Archived invitation choice", {
        archived: true,
      });
      const partner = await workspace.addOrganization("Existing assignment");
      await workspace.addAssignment(project.id, partner.id, firstDate);
      await workspace.signIn(page);
      await page.setViewportSize({ width: 1440, height: 900 });
      await page
        .context()
        .grantPermissions(["clipboard-read", "clipboard-write"]);
      await page.goto(root);
      await showInvitationForm(page);
      await page.getByTestId("invite-project").click();
      await expect(
        page.getByTestId(`invite-project-${project.id}`),
      ).toBeVisible();
      await expect(page.getByTestId(`invite-project-${archived.id}`)).toHaveCount(
        0,
      );
      await page.getByTestId(`invite-project-${project.id}`).click();
      const firstEmail = workspace.recipientEmail("first");
      await page.getByTestId("invite-email").fill(firstEmail);

      const submit = page.getByTestId("invite-submit");
      const gate = Promise.withResolvers<void>();
      const createUrl = "**/api/rpc/projectPartnerships/createSetupLink";
      let submissions = 0;
      await page.route(createUrl, async (intercepted) => {
        submissions += 1;
        await gate.promise;
        await intercepted.continue();
      });
      try {
        await submit.click();
        await expect(submit).toBeDisabled();
        await page.getByTestId("invite-email").press("Enter");
      } finally {
        gate.resolve();
      }
      const firstId = await copyFreshInvitation(page);
      await expectFixtureValues(
        inviteRow(page, firstId),
        firstEmail,
        project.name,
      );
      await page.unroute(createUrl);
      expect(submissions).toBe(1);
      await page.getByTestId("partners-invite-toggle").click();
      await expectNoPrivateLink(page);
      await showInvitationForm(page);
      await expectNoPrivateLink(page);
      await page.reload();
      await expect(inviteRow(page, firstId)).toHaveAttribute(
        "data-status",
        "open",
      );
      await showInvitationForm(page);
      await expectNoPrivateLink(page);

      const secondEmail = workspace.recipientEmail("second");
      await fillInvitation(page, project.id, secondEmail);
      await submit.click();
      const secondId = await copyFreshInvitation(page);
      expect(secondId).not.toBe(firstId);
      await expectFixtureValues(
        inviteRow(page, secondId),
        secondEmail,
        project.name,
      );
      await partnerRow(page, partner.id).click();
      await expectProfile(page, partner.id, 1, firstDate);
      await expectNoPrivateLink(page);
      await page.getByTestId("partners-back").click();
      await expect(inviteRow(page, secondId)).toHaveAttribute(
        "data-status",
        "open",
      );
      await showInvitationForm(page);
      await expectNoPrivateLink(page);
    },
  );

  workspaceTest(
    "does not carry Partners data or access across Organization switches",
    async ({ page, workspace }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      const first = await workspace.addProject("First Hosting Organization");
      const partner = await workspace.addOrganization("First scope Partner");
      await workspace.addAssignment(first.id, partner.id, firstDate);
      const original = await workspace.addInvitation(first.id, "open");
      const next = await workspace.addOrganization("Second Hosting Organization");
      await workspace.addMembership(
        next.id,
        ORGANIZATION_ROLES.OrganizationAdmin,
      );
      const second = await workspace.addProject("Second Hosting Project", {
        organizationId: next.id,
      });
      const replacement = await workspace.addInvitation(
        second.id,
        "open",
        "replacement",
      );
      const restricted = await workspace.addOrganization(
        "Participant Organization",
      );
      await workspace.addMembership(
        restricted.id,
        ORGANIZATION_ROLES.Participant,
      );
      await workspace.signIn(page);
      await page
        .context()
        .grantPermissions(["clipboard-read", "clipboard-write"]);
      await page.goto(root);
      await inviteRow(page, original.id).click();
      await expectInvitation(details(page), "open", original, first.name);
      await expect(partnerRow(page, partner.id)).toBeVisible();

      await switchOrganization(page, next.id);
      await page.reload();
      await expectInvitation(
        inviteRow(page, replacement.id),
        "open",
        replacement,
        second.name,
      );
      await expect(inviteRow(page, original.id)).toHaveCount(0);
      await expect(details(page)).toHaveCount(0);
      await expect(partnerRow(page, partner.id)).toHaveCount(0);
      await page.goto(record(partner.id));
      await expect(page.getByTestId("partner-unavailable")).toBeVisible();
      await expect(page.getByTestId("partner-profile")).toHaveCount(0);

      await page.goto(root);
      await showInvitationForm(page);
      await fillInvitation(
        page,
        second.id,
        workspace.recipientEmail("scope-change"),
      );
      await page.getByTestId("invite-submit").click();
      const freshId = await copyFreshInvitation(page);
      await expect(inviteRow(page, freshId)).toHaveAttribute(
        "data-status",
        "open",
      );
      await switchOrganization(page, restricted.id);
      await page.reload();
      await expect(page.getByTestId("partners-denied")).toBeVisible();
      await expect(page.getByTestId("destination-partners")).toHaveCount(0);
      await expect(page.getByTestId("partners-search")).toHaveCount(0);
      await expect(details(page)).toHaveCount(0);
      await expectNoPrivateLink(page);
    },
  );

  workspaceTest(
    "phone users can select a Partner and use the panel without motion",
    async ({ page, workspace }) => {
      const partner = await workspace.addOrganization("Phone Partner");
      const project = await workspace.addProject("Phone Project");
      await workspace.addAssignment(project.id, partner.id, firstDate);
      await workspace.signIn(page);
      await page.setViewportSize({ width: 390, height: 800 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(root);
      await partnerRow(page, partner.id).filter({ visible: true }).click();
      await expectProfile(page, partner.id, 1);
      await openPanel(page);
      const sidePanel = panel(page);
      await expect(sidePanel).toBeInViewport({ ratio: 1 });
      await expect
        .poll(() =>
          sidePanel.evaluate((node) => {
            const { left, right } = node.getBoundingClientRect();
            const rail = document.querySelector(
              '[data-shell-region="destinations"]',
            );
            return (
              left === rail?.getBoundingClientRect().right &&
              right === window.innerWidth &&
              node.getAnimations().length === 0
            );
          }),
        )
        .toBe(true);
      await expect(sidePanel.getByRole("separator")).toBeHidden();
      const remove = sidePanel.getByTestId(`remove-partner-${project.id}`);
      await expect(remove).toBeInViewport();
      await remove.click();
      await page.getByTestId("confirm-dialog-cancel").click();
      await expect(remove).toBeFocused();
      await page.getByTestId("shell-panel-close").click();
      await expect(sidePanel).toBeHidden();
      await page.getByTestId("partners-back").click();
      await expect(inbox(page)).toBeVisible();
    },
  );
});
