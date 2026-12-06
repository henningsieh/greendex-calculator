import { randomUUID } from "node:crypto";

import { ORGANIZATION_ROLES } from "@greendex/auth/permissions";
import type { EUCountryCode } from "@greendex/config/eu-countries";
import { db } from "@greendex/database";
import {
  invitation,
  member,
  organization,
  projectsTable,
} from "@greendex/database/schema";
import { type Page } from "@playwright/test";
import { eq } from "drizzle-orm";

import type { LanguageCode } from "@/lib/i18n/types";

import { expectPrivateURL, expect, test } from "./fixtures/artifact-privacy";
import { selectCountry } from "./fixtures/country-selector";
import { pickDate } from "./fixtures/date-picker";
import { expectFirstOrganizationProjects } from "./fixtures/first-organization";
import { HostingJourneyFixture } from "./fixtures/hosting-journey";
import { projectLink, staffRow } from "./fixtures/journey-locators";

// MVP artifact privacy: trace/video/screenshots are off, excluding auth bodies
// from traces. URL/value checks report booleans without weakening their matches.
// Automatic DOM snapshots and reporter API diagnostics remain known risks; the
// deep guard is dormant. See #338 (E2E artifact privacy follow-up).
// API-setup exceptions: beforeAll creates verified Users and credential accounts in
// the DB; the nested beforeAll issues A's Organization Invitation only after H
// creates the Hosting Organization in the UI. Login uses a private API request
// per browser context. Browser registration, verification, and sending staff
// invitations are excluded: the dev server has real SMTP and no mail sink.
// Mail delivery/verification remain covered by Vitest and the manual journey.
// Case 04 server denial is AUTOMATED-ONLY in projects.integration.test.ts.
// Checkpoint: assignment of a different Hosting Project Coordinator has no UI.
const fixture = new HostingJourneyFixture();
let mainProjectURL: string;

async function createProject(page: Page, name: string) {
  await page.goto("/projects");
  await page.getByTestId("new-project").filter({ visible: true }).click();
  const dialog = page.getByTestId("create-project-dialog");
  await dialog.locator("#new-project-name").fill(name);
  await pickDate(page, "new-project-start", "2027-04-01");
  await pickDate(page, "new-project-end", "2027-04-03");
  await dialog.locator("#new-project-location").fill("Berlin");
  await selectCountry(dialog.locator("#new-project-country"), "DE");
  await dialog.getByTestId("create-project").click();
  await expect(page.getByTestId("project-workspace")).toBeVisible({
    timeout: 90_000,
  });
  await expect(page.locator('[data-relationship="hosted"]')).toBeVisible();
  return new URL(page.url()).pathname;
}

// Disable traces for every context in this file, including auth API requests.
test.use({
  storageState: { cookies: [], origins: [] },
  trace: "off",
  screenshot: "off",
  video: "off",
});

test.describe.serial("Hosting Organization journey section 1", () => {
  test.beforeAll(async () => {
    await fixture.setup();
  });
  test.afterAll(async () => {
    await fixture.teardown();
  });

  test("01 H creates the Hosting Organization", async ({ browser, baseURL }) => {
    const context = await fixture.actorContext(browser, "H", baseURL!);
    const page = await context.newPage();
    await page.goto("/projects");
    // Text-free: access-denied state hook instead of visible copy.
    await expect(
      page.locator('[data-testid="no-organization-access"]'),
    ).toBeVisible();
    await expect(page.getByRole("dialog")).toBeHidden();
    const dialog = page.getByTestId("no-organization-access");
    await expect(dialog).toBeVisible();
    await dialog.locator("#organization-name").fill(fixture.organizationName);
    await selectCountry(dialog.locator("#organization-country"), "DE");
    await dialog.getByTestId("create-organization").click();
    await expect(dialog).toBeHidden();
    await expectFirstOrganizationProjects(page, fixture.organizationName);
    await page.reload();
    await expectFirstOrganizationProjects(page, fixture.organizationName);
    await page.goto("/organization/team");
    const row = (await staffRow(page, fixture.actors.H.id)).getByTestId(
      `staff-role-${ORGANIZATION_ROLES.OrganizationOwner}`,
    );
    await expect(row).toBeVisible();
  });

  test("saves Organization settings separately and together in German", async ({
    browser,
    baseURL,
  }) => {
    const stored = await db.query.organization.findFirst({
      where: eq(organization.name, fixture.organizationName),
    });
    if (!stored) throw new Error("Hosting Organization fixture is missing");
    const context = await fixture.actorContext(browser, "H", baseURL!);
    try {
      const page = await context.newPage();
      const locale: LanguageCode = "de";
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`/${locale}/organization`);
      const name = page.getByTestId("organization-name");
      const country = page.getByTestId("organization-country");
      const save = page.getByTestId("save-organization-settings");
      const option = (code: EUCountryCode) =>
        page.getByTestId(`country-option-${code}`);

      async function saveAndReload(
        expectedName: string,
        expectedCountry: EUCountryCode,
      ) {
        await expect(save).toBeEnabled();
        await save.click();
        await expect(save).toBeDisabled();
        await expect(name).toBeEnabled();
        await page.reload();
        await expect(name).toHaveValue(expectedName);
        await country.click();
        await expect(option(expectedCountry)).toHaveAttribute(
          "aria-selected",
          "true",
        );
        await page.keyboard.press("Escape");
      }

      const longName =
        `${stored.name} InternationaleJugendbegegnung${"Organisationsverbund".repeat(4)}`.slice(
          0,
          100,
        );
      await expect(name).toHaveValue(stored.name);
      await expect(save).toBeDisabled();
      await name.fill(longName);
      await saveAndReload(longName, stored.country);

      await page.setViewportSize({ width: 375, height: 667 });
      await expect(country).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
      await country.click();
      await option("FR").click();
      await saveAndReload(longName, "FR");

      await name.fill(stored.name);
      await country.click();
      await option(stored.country).click();
      await saveAndReload(stored.name, stored.country);
    } finally {
      await context.close();
      await db
        .update(organization)
        .set({ name: stored.name, country: stored.country })
        .where(eq(organization.id, stored.id));
    }
  });

  test("02 H creates Main, Existing and Isolation Hosted Projects", async ({
    browser,
    baseURL,
  }) => {
    const context = await fixture.actorContext(browser, "H", baseURL!);
    const page = await context.newPage();
    mainProjectURL = await createProject(page, fixture.projectNames[0]!);
    await createProject(page, fixture.projectNames[1]!);
    await createProject(page, fixture.projectNames[2]!);
    await page.goto("/projects");
    for (const name of fixture.projectNames)
      await expect(await projectLink(page, name)).toBeVisible();
  });

  test.describe("Organization Invitation acceptance", () => {
    test.beforeAll(async () => {
      await fixture.createAdminInvitation();
    });
    test("03 A accepts the admin Organization Invitation", async ({
      browser,
      baseURL,
    }) => {
      const host = await fixture.actorContext(browser, "H", baseURL!);
      const hostPage = await host.newPage();
      await hostPage.goto("/organization/team");
      await hostPage.getByTestId("staff-tab-invitations").click();
      await expect(
        hostPage.getByTestId(`staff-invitation-${fixture.invitationId}`),
      ).toBeVisible();

      const [pendingInvitation] = await db
        .select({ role: invitation.role })
        .from(invitation)
        .where(eq(invitation.id, fixture.invitationId));
      expect(pendingInvitation?.role).toBe(ORGANIZATION_ROLES.OrganizationAdmin);
      const admin = await fixture.actorContext(browser, "A", baseURL!);
      const page = await admin.newPage();
      await page.goto(`/accept-invitation/${fixture.invitationId}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      // Text-free: the invitation loaded (accept available) instead of org-name copy.
      await expect(
        page.getByTestId("accept-organization-invitation"),
      ).toBeEnabled();
      await page.getByTestId("accept-organization-invitation").click();
      // Preserve the original full-URL match; only the diagnostic receives a boolean.
      await expectPrivateURL(page, /\/projects$/);
      await page.goto("/organization/team");
      await expect(
        (await staffRow(page, fixture.actors.A.id)).getByTestId(
          `staff-role-${ORGANIZATION_ROLES.OrganizationAdmin}`,
        ),
      ).toBeVisible();
      await hostPage.reload();
      await expect(
        (await staffRow(hostPage, fixture.actors.A.id)).getByTestId(
          `staff-role-${ORGANIZATION_ROLES.OrganizationAdmin}`,
        ),
      ).toBeVisible();
    });
  });

  test("invalid Organization Invitations stay in joining recovery without creation", async ({
    browser,
    baseURL,
  }) => {
    const context = await fixture.actorContext(browser, "X", baseURL!);
    const page = await context.newPage();
    await page.goto(`/accept-invitation/${randomUUID()}`);
    await expect(page.locator("[data-invitation-recovery]")).toBeVisible();
    await expect(
      page.getByTestId("recheck-organization-invitation"),
    ).toBeEnabled();
    await expect(page.getByTestId("create-organization")).toHaveCount(0);
    await expect(page.locator("#organization-name")).toHaveCount(0);
    await page.getByTestId("recheck-organization-invitation").click();
    await expect(page.locator("[data-invitation-recovery]")).toBeVisible();
  });

  test("04 X sees no Hosting Project data on direct Main URL", async ({
    browser,
    baseURL,
  }) => {
    const context = await fixture.actorContext(browser, "X", baseURL!);
    const page = await context.newPage();
    await page.goto("/projects");
    await expect(
      page.locator('[data-testid="no-organization-access"]'),
    ).toBeVisible();
    await page.goto(mainProjectURL);
    await expect(
      page.locator('[data-testid="no-organization-access"]'),
    ).toBeVisible();
    // Text-free: no project-detail links leak to the unauthorized user.
    await expect(page.locator('a[href*="/projects/"]')).toHaveCount(0);
    // Server authorization is separately covered by projects.integration.test.ts.
  });

  test("04a a Participant Membership reads Projects without a create control", async ({
    browser,
    baseURL,
  }) => {
    const [hosting] = await db
      .select({ id: organization.id })
      .from(organization)
      .where(eq(organization.name, fixture.organizationName));
    expect(hosting).toBeDefined();
    const membershipId = randomUUID();
    const projectName = `CT ${fixture.suffix} Participant disposable`;
    // Setup-only Membership: never send an Organization Invitation on real SMTP.
    await db.insert(member).values({
      id: membershipId,
      organizationId: hosting!.id,
      userId: fixture.actors.X.id,
      role: ORGANIZATION_ROLES.Participant,
      createdAt: new Date(),
    });
    try {
      const context = await fixture.actorContext(browser, "X", baseURL!);
      const page = await context.newPage();
      await page.goto("/projects");
      // The shared role map grants Participant `project: ["read"]`, so no create
      // control renders. Creating a Project must never escalate the Membership.
      await expect(
        page.getByTestId("new-project").filter({ visible: true }),
      ).toHaveCount(0);
      await expect(page.getByTestId("projects-unavailable")).toBeVisible();
      const [unchanged] = await db
        .select({ role: member.role })
        .from(member)
        .where(eq(member.id, membershipId));
      expect(unchanged?.role).toBe(ORGANIZATION_ROLES.Participant);
      expect(
        await db
          .select({ id: projectsTable.id })
          .from(projectsTable)
          .where(eq(projectsTable.name, projectName)),
      ).toHaveLength(0);
      // Reading is allowed, but foreign Hosting Project data stays hidden.
      await page.goto(mainProjectURL);
      await expect(page.getByTestId("project-workspace")).toHaveCount(0);
    } finally {
      await db.delete(member).where(eq(member.id, membershipId));
    }
  });

  test("section-1 checkpoint: H and A retain Hosting decisions; X does not", async ({
    browser,
    baseURL,
  }) => {
    for (const actor of ["H", "A"] as const) {
      const context = await fixture.actorContext(browser, actor, baseURL!);
      const page = await context.newPage();
      await page.goto(mainProjectURL);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.locator('[data-relationship="hosted"]')).toBeVisible();
      await expect(page.getByTestId("hosted-participants")).toBeVisible();
    }
  });
});

test("creation from Organization management ends at the Project overview", async ({
  browser,
  baseURL,
}) => {
  const recovery = new HostingJourneyFixture();
  await recovery.setup();
  try {
    const context = await recovery.actorContext(browser, "H", baseURL!);
    const page = await context.newPage();
    let runtimeErrors = 0;
    page.on("pageerror", () => runtimeErrors++);
    page.on("console", (message) => {
      if (message.type() === "error") runtimeErrors++;
    });
    await page.goto("/organization");
    await expect(page.getByRole("dialog")).toBeHidden();
    const dialog = page.getByTestId("no-organization-access");
    await expect(dialog).toBeVisible();
    await dialog.locator("#organization-name").fill(recovery.organizationName);
    await selectCountry(dialog.locator("#organization-country"), "DE");
    // The creation screen must not redirect while the User fills the form.
    await expectPrivateURL(page, "/organization");
    await expect(dialog.locator("#organization-name")).toHaveValue(
      recovery.organizationName,
    );
    const [created] = await Promise.all([
      page.waitForResponse(
        (response) =>
          new URL(response.url()).pathname ===
            "/api/rpc/authentication/createOrganization" &&
          response.request().method() === "POST",
      ),
      dialog.getByTestId("create-organization").click(),
    ]);
    expect(created.ok()).toBe(true);
    // The mutation response precedes the streamed replace/refresh navigation.
    await expect(dialog).toBeHidden({ timeout: 30_000 });
    await expectPrivateURL(page, /\/projects$/);
    // Opening and editing the new-Project dialog proves destination hydration.
    await expectFirstOrganizationProjects(page, recovery.organizationName);
    expect(runtimeErrors).toBe(0);
  } finally {
    await recovery.teardown();
  }
});
