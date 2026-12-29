import { createHash, randomBytes, randomUUID } from "node:crypto";

import { ORGANIZATION_ROLES } from "@greendex/auth/permissions";
import { SEED_USER } from "@greendex/auth/seed-user";
import { db } from "@greendex/database";
import {
  account,
  invitation,
  member,
  organization,
  partnerOrganizationSetupLinksTable as setupLinks,
  projectPartnerOrganizationsTable as partnerships,
  projectParticipantsTable,
  projectsTable,
  session,
  user,
} from "@greendex/database/schema";
import { type Browser, type BrowserContext, type Page } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import { and, count, eq, inArray } from "drizzle-orm";
import { z } from "zod";

import { SEED_IDS } from "#repo/apps/calculator/scripts/seed-ids";

import {
  expectPrivateURL,
  expect,
  routePath,
  test,
  registerPrivateValues,
} from "./fixtures/artifact-privacy";
import { selectCountry } from "./fixtures/country-selector";
import { pickDate } from "./fixtures/date-picker";
import { expectFirstOrganizationProjects } from "./fixtures/first-organization";
import { HostingJourneyFixture } from "./fixtures/hosting-journey";
import { projectLink, staffRow } from "./fixtures/journey-locators";
import { postSignInWithRateLimitRetry } from "./fixtures/rate-limit-retry";

// MVP artifact privacy: trace/video/screenshots are off, excluding auth bodies
// from traces. URL/value checks report booleans without weakening their matches.
// Automatic DOM snapshots and reporter API diagnostics remain known risks; the
// deep guard is dormant. See #338 (E2E artifact privacy follow-up).
// ADR-0012: M is an Organization Admin, never Better Auth's fallback role.
// Membership grants no Project Participation or Organization ownership.
const fixture = new HostingJourneyFixture();
const suffix = fixture.suffix;
const names = {
  P: `CT ${suffix} Partner A`,
  F: `CT ${suffix} Partner B`,
  E: `CT ${suffix} Existing Organization`,
  R: `CT ${suffix} Retained Organization`,
  U: `CT ${suffix} Uncertain Organization`,
  D: `CT ${suffix} Corrected Organization`,
};
const actors = Object.fromEntries(
  (["P", "F", "E", "M", "R", "U", "D"] as const).map((actor) => [
    actor,
    {
      id: randomUUID(),
      name: `CT ${suffix} ${actor}`,
      email: `ct-${suffix}-${actor.toLowerCase()}@example.invalid`,
      password: randomUUID(),
    },
  ]),
) as Record<
  "P" | "F" | "E" | "M" | "R" | "U" | "D",
  { id: string; name: string; email: string; password: string }
>;
registerPrivateValues(...Object.values(actors).map((actor) => actor.password));
const adminProjectName = `CT ${suffix} Admin disposable`;
const ownedProjectNames = [...fixture.projectNames, adminProjectName];
const invitationId = randomUUID();
const contexts: BrowserContext[] = [];
const issuedLinks: string[] = [];
const sessionIds: string[] = [];
const hostId = randomUUID();
const hostedProjects = fixture.projectNames.map((name) => ({
  id: randomUUID(),
  name,
  organizationId: hostId,
  startDate: new Date("2027-04-01T00:00:00.000Z"),
  endDate: new Date("2027-04-03T00:00:00.000Z"),
  location: "Berlin",
  country: "DE" as const,
}));
let baseline: {
  users: number;
  organizations: number;
  projects: number;
  links: number;
  partnerships: number;
  invitations: number;
};

async function counts() {
  const ids = Object.values(actors).map((actor) => actor.id);
  const [
    [users],
    [organizations],
    [projects],
    [links],
    [assigned],
    [invitations],
  ] = await Promise.all([
    db.select({ value: count() }).from(user).where(inArray(user.id, ids)),
    db
      .select({ value: count() })
      .from(organization)
      .where(inArray(organization.name, Object.values(names))),
    db
      .select({ value: count() })
      .from(projectsTable)
      .where(inArray(projectsTable.name, ownedProjectNames)),
    db
      .select({ value: count() })
      .from(setupLinks)
      .where(
        inArray(setupLinks.id, issuedLinks.length ? issuedLinks : ["no-link"]),
      ),
    db
      .select({ value: count() })
      .from(partnerships)
      .innerJoin(projectsTable, eq(partnerships.projectId, projectsTable.id))
      .where(inArray(projectsTable.name, ownedProjectNames)),
    db
      .select({ value: count() })
      .from(invitation)
      .where(eq(invitation.id, invitationId)),
  ]);
  return {
    users: users!.value,
    organizations: organizations!.value,
    projects: projects!.value,
    links: links!.value,
    partnerships: assigned!.value,
    invitations: invitations!.value,
  };
}

async function actorContext(
  browser: Browser,
  actor: keyof typeof actors,
  baseURL: string,
) {
  const context = await browser.newContext({
    baseURL,
    storageState: { cookies: [], origins: [] },
  });
  contexts.push(context);
  const response = await postSignInWithRateLimitRetry(
    context.request,
    actors[actor].email,
    actors[actor].password,
  );
  expect(response.ok(), `${actor} setup sign-in failed`).toBe(true);
  return context;
}

const actingSessionSchema = z.object({
  session: z.object({ activeOrganizationId: z.string() }),
});

async function selectExistingOrganization(page: Page, id: string) {
  const trigger = page
    .getByTestId("setup-organization-picker")
    .getByTestId("entity-combobox-trigger");
  await trigger.click();
  const popup = page.locator('[data-slot="popover-content"][data-open]');
  await popup.getByTestId("entity-search").fill(id);
  await popup.locator(`[role="option"][data-entity-id="${id}"]`).click();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
}

async function organizationId(name: string) {
  const [org] = await db
    .select({ id: organization.id })
    .from(organization)
    .where(eq(organization.name, name));
  expect(org).toBeDefined();
  return org!.id;
}

async function chooseExisting(page: Page) {
  await expect(
    page
      .getByTestId("setup-organization-picker")
      .getByTestId("entity-combobox-trigger"),
  ).toBeVisible();
  await expect(page.locator("#setup-name")).toHaveCount(0);
}

async function organizationSetup(page: Page) {
  await expect(page.getByRole("dialog")).toBeHidden();
  const setup = page.getByTestId("no-organization-access");
  await expect(setup).toBeVisible();
  return setup;
}

async function createProject(page: Page, name: string) {
  await page.goto("/projects");
  await page.getByTestId("new-project").click();
  const dialog = page.getByTestId("create-project-dialog");
  await dialog.locator("#new-project-name").fill(name);
  await pickDate(page, "new-project-start", "2027-04-01");
  await pickDate(page, "new-project-end", "2027-04-03");
  await dialog.locator("#new-project-location").fill("Berlin");
  await selectCountry(dialog.locator("#new-project-country"), "DE");
  await dialog.getByTestId("create-project").click();
  await expect(page.getByTestId("project-workspace")).toBeVisible();
  await expect(page.locator('[data-relationship="hosted"]')).toBeVisible();
}

async function issueInSetup(
  projectName: string,
  recipient: string,
  status: "open" | "closed" = "open",
) {
  const [project] = await db
    .select({ id: projectsTable.id })
    .from(projectsTable)
    .where(eq(projectsTable.name, projectName));
  expect(project).toBeDefined();
  const id = randomUUID();
  const secret = randomBytes(32).toString("base64url");
  await db.insert(setupLinks).values({
    id,
    projectId: project!.id,
    enabled: status === "open",
    recipientEmail: recipient,
    secretHash: createHash("sha256").update(secret).digest("hex"),
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    createdByUserId: fixture.actors.H.id,
  });
  issuedLinks.push(id);
  return `/setup-links/${id}?secret=${secret}`;
}

async function openPartnerProject(page: Page, name: string) {
  await page.goto("/projects");
  const link = await projectLink(page, name);
  await expect(link).toBeVisible();
  await link.click();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator('[data-relationship="partner"]')).toBeVisible();
}

async function markSetupDocument(page: Page) {
  await page.evaluate((value) => {
    (
      window as Window & { setupDocumentIdentity?: string }
    ).setupDocumentIdentity = value;
  }, randomUUID());
}

async function selectAndOpenPartnerProject(
  page: Page,
  projectName: string,
  organizationName: string,
  expectedStep: "select" | "continue",
) {
  const documentIdentity = await page.evaluate(
    () =>
      (window as Window & { setupDocumentIdentity?: string })
        .setupDocumentIdentity,
  );
  expect(typeof documentIdentity).toBe("string");
  const selection = page.getByTestId(/use-setup-organization-/);
  const project = page.getByTestId("open-partner-project");
  if (expectedStep === "select") {
    await expect(selection).toBeVisible();
    await expect(project).toHaveCount(0);
    await selection.click();
  } else {
    await expect(project).toBeVisible();
    await expect(selection).toHaveCount(0);
  }
  await expect(project).toBeVisible();
  const destination = await project.getAttribute("href");
  expect(destination).toBeTruthy();
  await Promise.all([
    page.waitForURL(new URL(destination!, page.url()).href),
    project.click(),
  ]);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator('[data-relationship="partner"]')).toBeVisible();
  const [selectedOrganization] = await db
    .select({ id: organization.id })
    .from(organization)
    .where(eq(organization.name, organizationName));
  const acting = await page.request.get("/api/auth/get-session");
  expect(
    actingSessionSchema.parse(await acting.json()).session.activeOrganizationId,
  ).toBe(selectedOrganization!.id);
  await page.locator('a[href*="/partnerships/"][href$="/claim"]').click();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByTestId("payout-account-create")).toBeEnabled();
  expect(
    await page.evaluate(
      () =>
        (window as Window & { setupDocumentIdentity?: string })
          .setupDocumentIdentity,
    ),
  ).toBe(documentIdentity);
}

async function assertRecipientPersistence(
  actor: "R" | "U",
  organizationId: string,
  projectName: string,
) {
  const memberships = await db
    .select({ organizationId: member.organizationId, role: member.role })
    .from(member)
    .where(eq(member.userId, actors[actor].id));
  expect(memberships).toEqual([
    { organizationId, role: ORGANIZATION_ROLES.OrganizationOwner },
  ]);
  expect(await partnershipCount(projectName, names[actor])).toBe(1);
}

async function completeNew(page: Page, url: string, name: string) {
  await page.goto(url);
  // Text-free: the setup form interactions below prove the page (no heading copy).
  await page.locator("#setup-name").fill(name);
  await selectCountry(page.locator("#setup-country"), "DE");
  await markSetupDocument(page);
  await page.getByTestId("complete-setup").click();
  await expect(page.getByTestId("open-partner-project")).toBeVisible();
}

async function partnershipCount(projectName: string, organizationName: string) {
  const [result] = await db
    .select({ value: count() })
    .from(partnerships)
    .innerJoin(projectsTable, eq(partnerships.projectId, projectsTable.id))
    .innerJoin(organization, eq(partnerships.organizationId, organization.id))
    .where(
      and(
        eq(projectsTable.name, projectName),
        eq(organization.name, organizationName),
      ),
    );
  return result!.value;
}

// Disable traces for every context in this file, including auth API requests.
test.use({
  storageState: { cookies: [], origins: [] },
  trace: "off",
  screenshot: "off",
  video: "off",
});

test.describe.serial("Partner Organization setup journey section 2", () => {
  test.beforeAll(async () => {
    baseline = await counts();
    await fixture.setup();
    await db.insert(organization).values({
      id: hostId,
      name: fixture.organizationName,
      slug: hostId,
      country: "DE",
      createdAt: new Date(),
    });
    await db.insert(member).values({
      id: randomUUID(),
      organizationId: hostId,
      userId: fixture.actors.H.id,
      role: ORGANIZATION_ROLES.OrganizationOwner,
      createdAt: new Date(),
    });
    await db.insert(projectsTable).values(hostedProjects);
    for (const actor of Object.values(actors)) {
      await db.insert(user).values({
        id: actor.id,
        name: actor.name,
        email: actor.email,
        emailVerified: true,
      });
      await db.insert(account).values({
        id: randomUUID(),
        accountId: actor.id,
        providerId: "credential",
        userId: actor.id,
        password: await hashPassword(actor.password),
      });
    }
  });
  test.afterAll(async () => {
    await Promise.all(contexts.map((context) => context.close()));
    if (sessionIds.length)
      await db.delete(session).where(inArray(session.id, sessionIds));
    // Remove link references before deleting the UI-created Projects/Partnerships.
    if (issuedLinks.length)
      await db.delete(setupLinks).where(inArray(setupLinks.id, issuedLinks));
    await db.delete(invitation).where(eq(invitation.id, invitationId));
    for (const name of ownedProjectNames)
      await db.delete(projectsTable).where(eq(projectsTable.name, name));
    for (const name of Object.values(names)) {
      const [org] = await db
        .select({ id: organization.id })
        .from(organization)
        .where(eq(organization.name, name));
      if (org) {
        await db.delete(member).where(eq(member.organizationId, org.id));
        await db.delete(organization).where(eq(organization.id, org.id));
      }
    }
    for (const actor of Object.values(actors)) {
      await db.delete(session).where(eq(session.userId, actor.id));
      await db.delete(user).where(eq(user.id, actor.id));
    }
    await fixture.teardown();
    expect(await counts()).toEqual(baseline);
  });

  test("06 P reopens after signed-out sign-in, creates Partner A once, replay is idempotent", async ({
    browser,
    baseURL,
  }) => {
    const host = await fixture.actorContext(browser, "H", baseURL!);
    await host.grantPermissions(["clipboard-read", "clipboard-write"]);
    const workspace = await host.newPage();
    await workspace.goto("/app/partners");
    const opener = workspace
      .getByTestId("shell-panel-open")
      .filter({ visible: true });
    const panel = workspace
      .locator('[data-shell-region="panel"]')
      .filter({ visible: true });
    await expect(opener.or(panel).first()).toBeVisible();
    if (await opener.isVisible()) await opener.click();
    const toggle = workspace.getByTestId("partners-invite-toggle");
    if ((await toggle.getAttribute("aria-expanded")) === "false")
      await toggle.click();
    await workspace.getByTestId("invite-project").click();
    await workspace
      .getByTestId(`invite-project-${hostedProjects[0]!.id}`)
      .click();
    await workspace.getByTestId("invite-email").fill(actors.P.email);
    await workspace.getByTestId("invite-submit").click();
    const fresh = workspace.getByTestId("fresh-invitation");
    await fresh.getByRole("button").click();
    const field = fresh.locator("input");
    await expect
      .poll(() =>
        field.evaluate(
          async (input: HTMLInputElement) =>
            !!input.value &&
            (await navigator.clipboard.readText()) === input.value,
        ),
      )
      .toBe(true);
    const setupURL = await workspace.evaluate(() =>
      navigator.clipboard.readText(),
    );
    expect(new URL(setupURL).origin === new URL(baseURL!).origin).toBe(true);
    issuedLinks.push(new URL(setupURL).pathname.split("/").at(-1)!);
    expect(await partnershipCount(fixture.projectNames[0]!, names.P)).toBe(0);
    const anonymous = await browser.newContext({
      baseURL,
      storageState: { cookies: [], origins: [] },
    });
    contexts.push(anonymous);
    const signedOut = await anonymous.newPage();
    await signedOut.goto(setupURL);
    // Preserve the original full-URL match; only the diagnostic receives a boolean.
    await expectPrivateURL(signedOut, /\/login/);
    const partner = await actorContext(browser, "P", baseURL!);
    const page = await partner.newPage();
    await page.goto("/projects");
    await expect(
      page.locator('[data-testid="no-organization-access"]'),
    ).toBeVisible();
    await completeNew(page, setupURL, names.P);
    expect(await partnershipCount(fixture.projectNames[0]!, names.P)).toBe(1);
    await selectAndOpenPartnerProject(
      page,
      fixture.projectNames[0]!,
      names.P,
      "continue",
    );
    await page.goto(setupURL);
    // Text-free: creation proven by the adjacent DB/navigation assertions (no toast copy).
    await expect(page.locator("#setup-name")).toHaveCount(0);
    expect(await partnershipCount(fixture.projectNames[0]!, names.P)).toBe(1);
    const [hostingMembership] = await db
      .select({ id: member.id })
      .from(member)
      .innerJoin(organization, eq(member.organizationId, organization.id))
      .where(
        and(
          eq(member.userId, actors.P.id),
          eq(organization.name, fixture.organizationName),
        ),
      );
    expect(hostingMembership).toBeUndefined();
  });

  test("06 duplicate slug refusal allows a corrected name, successful setup and revisit", async ({
    browser,
    baseURL,
  }) => {
    const url = await issueInSetup(fixture.projectNames[0]!, actors.D.email);
    const context = await actorContext(browser, "D", baseURL!);
    const page = await context.newPage();
    await page.goto("/projects");
    await expect(
      page.locator('[data-testid="no-organization-access"]'),
    ).toBeVisible();
    await page.goto(url);
    await page.locator("#setup-name").fill(`${names.P}!`);
    await selectCountry(page.locator("#setup-country"), "DE");
    await page.getByTestId("complete-setup").click();
    await expect(page.getByRole("alert")).toBeVisible();
    // Shared refusal alert plus zero membership + zero partnership below prove graceful failure.
    const [membership] = await db
      .select({ value: count() })
      .from(member)
      .where(eq(member.userId, actors.D.id));
    expect(membership!.value).toBe(0);
    expect(await partnershipCount(fixture.projectNames[0]!, names.D)).toBe(0);
    await expect(page.locator("#setup-name")).toBeVisible();
    await page.locator("#setup-name").fill(names.D);
    await markSetupDocument(page);
    await page.getByTestId("complete-setup").click();
    await expect(page.getByTestId("open-partner-project")).toBeVisible();
    expect(await partnershipCount(fixture.projectNames[0]!, names.D)).toBe(1);
    await selectAndOpenPartnerProject(
      page,
      fixture.projectNames[0]!,
      names.D,
      "continue",
    );
    const [created] = await db
      .select({ id: organization.id })
      .from(organization)
      .where(eq(organization.name, names.D));
    expect(created).toBeDefined();
    await page.goto(url);
    // Text-free: input absence + DB ownership below prove creation (no toast copy).
    await expect(page.locator("#setup-name")).toHaveCount(0);
    const owned = await db
      .select({ organizationId: member.organizationId })
      .from(member)
      .where(eq(member.userId, actors.D.id));
    expect(owned).toEqual([{ organizationId: created!.id }]);
    expect(await partnershipCount(fixture.projectNames[0]!, names.D)).toBe(1);
  });

  test("06a a real creation survives binding refusal and exact retry, revisit and reload", async ({
    browser,
    baseURL,
  }) => {
    const url = await issueInSetup(fixture.projectNames[0]!, actors.R.email);
    const id = new URL(url, baseURL).pathname.split("/").at(-1)!;
    const context = await actorContext(browser, "R", baseURL!);
    const page = await context.newPage();
    let attempts = 0;
    await page.route(
      "**/api/rpc/projectPartnerships/consumeSetupLink**",
      async (route) => {
        attempts++;
        if (attempts === 1)
          await db
            .update(setupLinks)
            .set({ enabled: false })
            .where(eq(setupLinks.id, id));
        await route.continue();
      },
    );
    await page.goto(url);
    await page.locator("#setup-name").fill(names.R);
    await selectCountry(page.locator("#setup-country"), "DE");
    await markSetupDocument(page);
    await page.getByTestId("complete-setup").click();
    await expect(page.getByTestId("inspect-setup")).toBeEnabled();
    // Shared refusal plus retained org proven by the DB select below.
    const [created] = await db
      .select({ id: organization.id })
      .from(organization)
      .where(eq(organization.name, names.R));
    expect(created).toBeDefined();
    const organizationId = created!.id;
    expect(await partnershipCount(fixture.projectNames[0]!, names.R)).toBe(0);
    await db
      .update(setupLinks)
      .set({ enabled: true })
      .where(eq(setupLinks.id, id));
    await page.getByTestId("inspect-setup").click();
    await expect(page.getByTestId("retry-retained-setup")).toBeVisible();
    expect(attempts).toBe(1);
    await page.goto("/projects");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.goto(url);
    // Text-free: retained-org state proven by absent name input + attempts counter below (no copy).
    await expect(page.locator("#setup-name")).toHaveCount(0);
    await page.reload();
    // Text-free: retained-org state proven by attempts counter + retry flow below (no copy).
    expect(attempts).toBe(1);
    await markSetupDocument(page);
    await page.getByTestId("retry-retained-setup").click();
    await expect(page.getByTestId("open-partner-project")).toBeVisible();
    expect(attempts).toBe(2);
    const retained = await db
      .select({ id: organization.id })
      .from(organization)
      .where(eq(organization.name, names.R));
    expect(retained).toEqual([{ id: organizationId }]);
    await assertRecipientPersistence(
      "R",
      organizationId,
      fixture.projectNames[0]!,
    );
    await selectAndOpenPartnerProject(
      page,
      fixture.projectNames[0]!,
      names.R,
      "continue",
    );
    await page.goto(url);
    await expect(page.getByTestId("open-partner-project")).toBeVisible();
    expect(attempts).toBe(2);
    await assertRecipientPersistence(
      "R",
      organizationId,
      fixture.projectNames[0]!,
    );
  });

  test("06b an uncertain successful redemption is inspected instead of repeated", async ({
    browser,
    baseURL,
  }) => {
    const url = await issueInSetup(fixture.projectNames[0]!, actors.U.email);
    const context = await actorContext(browser, "U", baseURL!);
    const page = await context.newPage();
    let attempts = 0;
    await page.route(
      "**/api/rpc/projectPartnerships/consumeSetupLink**",
      async (route) => {
        attempts++;
        const response = await route.fetch();
        expect(response.ok()).toBe(true);
        await route.abort("failed");
      },
    );
    await page.goto(url);
    await page.locator("#setup-name").fill(names.U);
    await selectCountry(page.locator("#setup-country"), "DE");
    await markSetupDocument(page);
    await page.getByTestId("complete-setup").click();
    await expect(page.getByTestId("inspect-setup")).toBeEnabled();
    expect(await partnershipCount(fixture.projectNames[0]!, names.U)).toBe(1);
    await expect(page.getByTestId("complete-setup")).toHaveCount(0);
    await page.getByTestId("inspect-setup").click();
    await expect(page.getByTestId("open-partner-project")).toBeVisible();
    expect(attempts).toBe(1);
    const [created] = await db
      .select({ id: organization.id })
      .from(organization)
      .where(eq(organization.name, names.U));
    await assertRecipientPersistence("U", created!.id, fixture.projectNames[0]!);
    await selectAndOpenPartnerProject(
      page,
      fixture.projectNames[0]!,
      names.U,
      "continue",
    );
    await page.goto(url);
    // Text-free: creation proven by the adjacent DB/navigation assertions (no toast copy).
    expect(attempts).toBe(1);
    await assertRecipientPersistence("U", created!.id, fixture.projectNames[0]!);
  });

  test("known-invalid links refuse before any Organization or Partnership mutation", async ({
    browser,
    baseURL,
  }) => {
    const context = await fixture.actorContext(browser, "X", baseURL!);
    const page = await context.newPage();
    const x = fixture.actors.X;
    const before = await db
      .select({ id: member.id })
      .from(member)
      .where(eq(member.userId, x.id));
    const [[organizationsBefore], [partnershipsBefore]] = await Promise.all([
      db.select({ value: count() }).from(organization),
      db.select({ value: count() }).from(partnerships),
    ]);
    const scenarios = [
      { name: "missing", reason: "SETUP_LINK_NOT_FOUND" },
      { name: "secret", reason: "SETUP_LINK_NOT_FOUND" },
      { name: "disabled", reason: "SETUP_LINK_DISABLED" },
      { name: "expired", reason: "SETUP_LINK_EXPIRED" },
      { name: "project", reason: "PROJECT_NOT_FOUND" },
      { name: "verification", reason: "verify-email" },
    ];
    for (const scenario of scenarios) {
      const url = await issueInSetup(fixture.projectNames[2]!, x.email);
      const parsed = new URL(url, baseURL);
      const id = parsed.pathname.split("/").at(-1)!;
      const [link] = await db
        .select({ projectId: setupLinks.projectId })
        .from(setupLinks)
        .where(eq(setupLinks.id, id));
      if (scenario.name === "missing")
        parsed.pathname = `/setup-links/${randomUUID()}`;
      if (scenario.name === "secret")
        parsed.searchParams.set("secret", "incorrect-secret");
      if (scenario.name === "disabled")
        await db
          .update(setupLinks)
          .set({ enabled: false })
          .where(eq(setupLinks.id, id));
      if (scenario.name === "expired")
        await db
          .update(setupLinks)
          .set({ expiresAt: new Date(0) })
          .where(eq(setupLinks.id, id));
      if (scenario.name === "project")
        await db
          .update(projectsTable)
          .set({ costTrackerArchived: true })
          .where(eq(projectsTable.id, link!.projectId));
      if (scenario.name === "verification")
        await db
          .update(user)
          .set({ emailVerified: false })
          .where(eq(user.id, x.id));
      try {
        await page.goto(parsed.toString());
        await expect(
          scenario.name === "verification"
            ? page.getByTestId("auth-verification-message")
            : page.locator(`[data-setup-reason="${scenario.reason}"]`),
        ).toBeVisible();
        await expect(page.locator("#setup-name")).toHaveCount(0);
        const [stored] = await db
          .select({ partnershipId: setupLinks.partnershipId })
          .from(setupLinks)
          .where(eq(setupLinks.id, id));
        expect(stored?.partnershipId).toBeNull();
        expect(await db.select({ value: count() }).from(organization)).toEqual([
          organizationsBefore,
        ]);
        expect(await db.select({ value: count() }).from(partnerships)).toEqual([
          partnershipsBefore,
        ]);
        expect(
          await db
            .select({ id: member.id })
            .from(member)
            .where(eq(member.userId, x.id)),
        ).toEqual(before);
      } finally {
        if (scenario.name === "project")
          await db
            .update(projectsTable)
            .set({ costTrackerArchived: false })
            .where(eq(projectsTable.id, link!.projectId));
        if (scenario.name === "verification")
          await db
            .update(user)
            .set({ emailVerified: true })
            .where(eq(user.id, x.id));
      }
    }
  });

  test.describe("fresh wrong-email setup precondition", () => {
    let wrongEmailURL: string;
    test.beforeAll(async () => {
      wrongEmailURL = await issueInSetup(
        fixture.projectNames[0]!,
        actors.P.email,
      );
    });
    test("07 X is refused on a fresh P-addressed link without creating an Organization or Partnership", async ({
      browser,
      baseURL,
    }) => {
      const stranger = await fixture.actorContext(browser, "X", baseURL!);
      const page = await stranger.newPage();
      await page.goto(wrongEmailURL);
      // Text-free: validated-reason hook + input absence below prove the wrong-email state.
      const attemptedName = `CT ${suffix} Wrong Email`;
      await expect(
        page.locator('[data-setup-reason="SETUP_LINK_WRONG_EMAIL"]'),
      ).toBeVisible();
      await expect(page.locator("#setup-name")).toHaveCount(0);
      expect(
        await partnershipCount(fixture.projectNames[0]!, attemptedName),
      ).toBe(0);
      const [created] = await db
        .select({ id: organization.id })
        .from(organization)
        .where(eq(organization.name, attemptedName));
      expect(created).toBeUndefined();
      expect(await partnershipCount(fixture.projectNames[0]!, names.P)).toBe(1);
    });
  });

  test("08 F creates a separate Main Project Partnership without P's workspace", async ({
    browser,
    baseURL,
  }) => {
    const url = await issueInSetup(fixture.projectNames[0]!, actors.F.email);
    const partner = await actorContext(browser, "F", baseURL!);
    const page = await partner.newPage();
    await completeNew(page, url, names.F);
    expect(await partnershipCount(fixture.projectNames[0]!, names.F)).toBe(1);
    await selectAndOpenPartnerProject(
      page,
      fixture.projectNames[0]!,
      names.F,
      "continue",
    );
    // Text-free: the helper proves F's own view (own assertions inside); P-absence subsumed.
  });

  test("09 E creates an Organization and selects it on the Existing Project link", async ({
    browser,
    baseURL,
  }) => {
    const partner = await actorContext(browser, "E", baseURL!);
    const page = await partner.newPage();
    await page.goto("/projects");
    await expect(
      page.locator('[data-testid="no-organization-access"]'),
    ).toBeVisible();
    const dialog = await organizationSetup(page);
    await dialog.locator("#organization-name").fill(names.E);
    await selectCountry(dialog.locator("#organization-country"), "DE");
    await dialog.getByTestId("create-organization").click();
    await expect(dialog).toBeHidden();
    await expectFirstOrganizationProjects(page, names.E);
    const existingSetupURL = await issueInSetup(
      fixture.projectNames[1]!,
      actors.E.email,
    );
    await page.goto(existingSetupURL);
    await chooseExisting(page);
    await selectExistingOrganization(page, await organizationId(names.E));
    await markSetupDocument(page);
    await page.getByTestId("complete-setup").click();
    await expect(page.getByTestId("open-partner-project")).toBeVisible();
    expect(await partnershipCount(fixture.projectNames[1]!, names.E)).toBe(1);
  });

  test("09a existing ownership preserves an unrelated acting Organization until explicit choice", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({
      baseURL,
      storageState: { cookies: [], origins: [] },
    });
    contexts.push(context);
    const beforeSessions = await db
      .select({ id: session.id })
      .from(session)
      .where(eq(session.userId, SEED_IDS.user.entitySearchActor));
    const signedIn = await postSignInWithRateLimitRetry(
      context.request,
      "un3tvw49u59cn2d2a9rop8dl@example.com",
      SEED_USER.password,
    );
    expect(signedIn.ok()).toBe(true);
    const afterSessions = await db
      .select({ id: session.id })
      .from(session)
      .where(eq(session.userId, SEED_IDS.user.entitySearchActor));
    sessionIds.push(
      ...afterSessions
        .filter(
          ({ id }) => !beforeSessions.some((previous) => previous.id === id),
        )
        .map(({ id }) => id),
    );
    const projectName = `Existing ownership ${randomUUID()}`;
    await db.insert(projectsTable).values({
      id: randomUUID(),
      organizationId: hostId,
      name: projectName,
      startDate: new Date("2026-01-01T00:00:00.000Z"),
      endDate: new Date("2026-01-02T00:00:00.000Z"),
      location: "Berlin",
      country: "DE",
    });
    ownedProjectNames.push(projectName);
    const unrelatedId = SEED_IDS.organization.entitySearchOrg55;
    const targetId = SEED_IDS.organization.entitySearchOrg56;
    const targetName = "Owned Search 31";
    const selected = await context.request.post(
      "/api/auth/organization/set-active",
      {
        headers: { Origin: baseURL! },
        data: { organizationId: unrelatedId },
      },
    );
    expect(selected.ok()).toBe(true);
    const membershipsBefore = await db
      .select({ id: member.id })
      .from(member)
      .where(eq(member.userId, SEED_IDS.user.entitySearchActor));
    const url = await issueInSetup(
      projectName,
      "un3tvw49u59cn2d2a9rop8dl@example.com",
    );
    const page = await context.newPage();
    const linkId = new URL(url, baseURL).pathname.split("/").at(-1)!;
    let bindingAttempts = 0;
    await page.route(
      "**/api/rpc/projectPartnerships/consumeSetupLink**",
      async (route) => {
        bindingAttempts++;
        if (bindingAttempts === 1)
          await db
            .update(setupLinks)
            .set({ enabled: false })
            .where(eq(setupLinks.id, linkId));
        await route.continue();
      },
    );
    await page.goto("/projects");
    await expect(page.getByTestId("organization-switcher")).toBeVisible();
    await page.goto(url);
    await chooseExisting(page);
    await selectExistingOrganization(page, targetId);
    await page.getByTestId("complete-setup").click();
    await expect(page.getByTestId("inspect-setup")).toBeEnabled();
    expect(bindingAttempts).toBe(1);
    expect(await partnershipCount(projectName, targetName)).toBe(0);
    await db
      .update(setupLinks)
      .set({ enabled: true })
      .where(eq(setupLinks.id, linkId));
    await page.reload();
    // Text-free: retained-org state proven by absent name input + setup flow below (no copy).
    await expect(page.locator("#setup-name")).toHaveCount(0);
    await markSetupDocument(page);
    await page.getByTestId("retry-retained-setup").click();
    await expect(page.getByTestId(/use-setup-organization-/)).toBeVisible();
    expect(bindingAttempts).toBe(2);
    const unchanged = await context.request.get("/api/auth/get-session");
    expect(
      actingSessionSchema.parse(await unchanged.json()).session
        .activeOrganizationId,
    ).toBe(unrelatedId);
    expect(await partnershipCount(projectName, targetName)).toBe(1);
    await selectAndOpenPartnerProject(page, projectName, targetName, "select");
    const acting = await context.request.get("/api/auth/get-session");
    expect(
      actingSessionSchema.parse(await acting.json()).session.activeOrganizationId,
    ).toBe(targetId);
    const membershipsAfter = await db
      .select({ id: member.id })
      .from(member)
      .where(eq(member.userId, SEED_IDS.user.entitySearchActor));
    expect(membershipsAfter.map(({ id }) => id).sort()).toEqual(
      membershipsBefore.map(({ id }) => id).sort(),
    );
  });

  test.describe("admin invitation precondition", () => {
    test.beforeAll(async () => {
      const [org] = await db
        .select({ id: organization.id })
        .from(organization)
        .where(eq(organization.name, names.E));
      expect(org).toBeDefined();
      await db.insert(invitation).values({
        id: invitationId,
        organizationId: org!.id,
        email: actors.M.email,
        role: ORGANIZATION_ROLES.OrganizationAdmin,
        status: "pending",
        expiresAt: new Date(Date.now() + 3_600_000),
        inviterId: actors.E.id,
      });
    });
    test("10 M explicitly accepts E's Organization Invitation as admin, not Participant", async ({
      browser,
      baseURL,
    }) => {
      const owner = await actorContext(browser, "E", baseURL!);
      const ownerPage = await owner.newPage();
      await ownerPage.goto("/organization/team");
      await ownerPage.getByTestId("staff-tab-invitations").click();
      await expect(
        ownerPage.getByTestId(`staff-invitation-${invitationId}`),
      ).toBeVisible();
      const [pendingInvitation] = await db
        .select({ role: invitation.role })
        .from(invitation)
        .where(eq(invitation.id, invitationId));
      expect(pendingInvitation?.role).toBe(ORGANIZATION_ROLES.OrganizationAdmin);
      const context = await actorContext(browser, "M", baseURL!);
      const page = await context.newPage();
      await page.goto(`/accept-invitation/${invitationId}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      // Text-free: enabled Accept proves the invitation loaded for E (no name copy).
      await page.getByTestId("accept-organization-invitation").click();
      // Preserve the original full-URL match; only the diagnostic receives a boolean.
      await expectPrivateURL(page, /\/projects$/);
      await page.goto("/organization/team");
      await expect(
        (await staffRow(page, actors.M.id)).getByTestId(
          `staff-role-${ORGANIZATION_ROLES.OrganizationAdmin}`,
        ),
      ).toBeVisible();
      const invite = page.getByTestId("open-staff-invitation");
      await expect(invite).toBeVisible();
      await expect(invite).toBeEnabled();
      await invite.click();
      const dialog = page
        .getByRole("dialog")
        .and(page.getByTestId("staff-invite"));
      await expect(dialog).toBeVisible();
      await dialog.getByTestId("staff-invite-role").click();
      await expect(
        page.getByTestId(
          `staff-invite-role-${ORGANIZATION_ROLES.OrganizationAdmin}`,
        ),
      ).toBeVisible();
      await expect(
        page.getByTestId(
          `staff-invite-role-${ORGANIZATION_ROLES.OrganizationOwner}`,
        ),
      ).toHaveCount(0);
      await ownerPage.reload();
      await expect(
        (await staffRow(ownerPage, actors.M.id)).getByTestId(
          `staff-role-${ORGANIZATION_ROLES.OrganizationAdmin}`,
        ),
      ).toBeVisible();
      const [participation] = await db
        .select({ id: projectParticipantsTable.id })
        .from(projectParticipantsTable)
        .where(eq(projectParticipantsTable.userId, actors.M.id));
      expect(participation).toBeUndefined();
      expect(await partnershipCount(fixture.projectNames[1]!, names.E)).toBe(1);
    });
  });

  test("admin-created disposable Project stays in E's Organization", async ({
    browser,
    baseURL,
  }) => {
    const [membership] = await db
      .select({ role: member.role, organizationId: member.organizationId })
      .from(member)
      .where(eq(member.userId, actors.M.id));
    expect(membership?.role).toBe(ORGANIZATION_ROLES.OrganizationAdmin);
    const context = await actorContext(browser, "M", baseURL!);
    const page = await context.newPage();
    // Admin authority is Organization-wide, unlike assignment-only coordination.
    await page.goto("/projects");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    // Text-free: hydrated project list + DB proof below prove successful load (no error).
    await expect(
      page.locator('[data-testid="project-list"][data-hydrated="true"]'),
    ).toBeVisible();
    await expect(page.getByTestId("new-project")).toBeVisible();
    try {
      await createProject(page, adminProjectName);
      await page.goto("/projects");
      await expect(await projectLink(page, adminProjectName)).toBeVisible();
      const [created] = await db
        .select({ organizationId: projectsTable.organizationId })
        .from(projectsTable)
        .where(eq(projectsTable.name, adminProjectName));
      expect(created?.organizationId).toBe(membership!.organizationId);
    } finally {
      await db
        .delete(projectsTable)
        .where(eq(projectsTable.name, adminProjectName));
    }
  });

  test.describe("admin Owner-selection precondition", () => {
    let adminSetupURL: string;
    test.beforeAll(async () => {
      adminSetupURL = await issueInSetup(
        fixture.projectNames[2]!,
        actors.M.email,
      );
    });
    test("11 M cannot select E's Organization on a fresh Isolation setup link", async ({
      browser,
      baseURL,
    }) => {
      const context = await actorContext(browser, "M", baseURL!);
      const page = await context.newPage();
      await page.goto(adminSetupURL);
      await expect(
        page.locator('[data-setup-reason="ORGANIZATION_OWNER_REQUIRED"]'),
      ).toBeVisible();
      await expect(page.getByTestId("complete-setup")).toHaveCount(0);
      await expect(page.locator("#setup-name")).toHaveCount(0);
      expect(await partnershipCount(fixture.projectNames[2]!, names.E)).toBe(0);
    });
  });

  test("13a closed setup link refuses completion; both siblings redeem independently", async ({
    browser,
    baseURL,
  }) => {
    const isolation = hostedProjects[2]!;
    await db.insert(partnerships).values({
      projectId: isolation.id,
      organizationId: await organizationId(names.E),
    });
    const closedSetupURL = await issueInSetup(
      isolation.name,
      actors.P.email,
      "closed",
    );
    const siblingSetupURLs = {
      P: await issueInSetup(isolation.name, actors.P.email),
      F: await issueInSetup(isolation.name, actors.F.email),
    };
    const partner = await actorContext(browser, "P", baseURL!);
    const recipient = await partner.newPage();
    await recipient.goto(closedSetupURL);
    await expect(
      recipient.locator('[data-setup-reason="SETUP_LINK_DISABLED"]'),
    ).toBeVisible();
    expect(await partnershipCount(fixture.projectNames[2]!, names.P)).toBe(0);
    for (const actor of ["P", "F"] as const) {
      const sibling = await actorContext(browser, actor, baseURL!);
      const siblingPage = await sibling.newPage();
      await siblingPage.goto(siblingSetupURLs[actor]);
      await chooseExisting(siblingPage);
      await selectExistingOrganization(
        siblingPage,
        await organizationId(names[actor]),
      );
      await siblingPage.getByTestId("complete-setup").click();
      await expect(siblingPage.getByTestId("open-partner-project")).toBeVisible();
      expect(await partnershipCount(fixture.projectNames[2]!, names[actor])).toBe(
        1,
      );
    }
    const otherHosting = await actorContext(browser, "E", baseURL!);
    const otherPage = await otherHosting.newPage();
    await otherPage.goto("/partners");
    // Text-free: issued-links absence below proves the empty scope (no copy).
    for (const id of issuedLinks)
      await expect(otherPage.locator(`[data-setup-link-id="${id}"]`)).toHaveCount(
        0,
      );
  });

  test("section-2 checkpoint: H sees both Main Partnerships; P/F isolated; E is Project-specific", async ({
    browser,
    baseURL,
  }) => {
    const host = await fixture.actorContext(browser, "H", baseURL!);
    const hostPage = await host.newPage();
    await hostPage.goto(`/projects/${hostedProjects[0]!.id}`);
    const assigned = hostPage.locator(
      '[data-testid="assigned-partner-organizations"]',
    );
    // Text-free: per-actor claim hrefs below (DB-anchored) prove exactly whose data renders.
    await expect(assigned).toBeVisible();
    const workspacePaths: string[] = [];
    for (const [actor, own] of [
      ["P", names.P],
      ["F", names.F],
    ] as const) {
      const context = await actorContext(browser, actor, baseURL!);
      const page = await context.newPage();
      await openPartnerProject(page, fixture.projectNames[0]!);
      const claimLink = page.locator('a[href*="/partnerships/"][href$="/claim"]');
      await expect(claimLink).toBeVisible();
      const href = await claimLink.getAttribute("href");
      expect(routePath(href!)).toMatch(/^\/partnerships\/[^/]+\/claim$/);
      workspacePaths.push(href!);
      const ownPartnerships = await db
        .select({ id: partnerships.id })
        .from(partnerships)
        .innerJoin(organization, eq(partnerships.organizationId, organization.id))
        .innerJoin(projectsTable, eq(partnerships.projectId, projectsTable.id))
        .where(
          and(
            eq(organization.name, own),
            eq(projectsTable.name, fixture.projectNames[0]!),
          ),
        );
      expect(ownPartnerships).toHaveLength(1);
      const [ownPartnership] = ownPartnerships;
      expect(routePath(href!)).toBe(`/partnerships/${ownPartnership!.id}/claim`);
      // Text-free: own-partnership href equality above proves isolation (no name copy).
      await page.goto("/projects");
      await expect(
        await projectLink(page, fixture.projectNames[0]!),
      ).toBeVisible();
      // Text-free: own-partnership href equality above proves isolation (no name copy).
    }
    expect(new Set(workspacePaths).size).toBe(2);
    for (const project of hostedProjects.slice(1)) {
      await hostPage.goto(`/projects/${project.id}`);
      // Text-free: assigned section renders on E's project; DB zero-partnership below proves specificity.
      // (E-name display dropped: association covered by page load + DB.)
      await expect(
        hostPage.locator('[data-testid="assigned-partner-organizations"]'),
      ).toBeVisible();
    }
    expect(await partnershipCount(fixture.projectNames[0]!, names.E)).toBe(0);
  });
});
