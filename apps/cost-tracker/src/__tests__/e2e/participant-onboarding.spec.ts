import { createHash, randomUUID } from "node:crypto";

import { ORGANIZATION_ROLES } from "@greendex/auth/permissions";
import { db } from "@greendex/database";
import {
  account,
  claimsTable,
  member,
  organization,
  partnerCoordinatorAssignmentsTable as coordinatorAssignments,
  participantAgreementAcceptancesTable as acceptances,
  participantEntryTokensTable as entryTokens,
  participantProfilesTable as profiles,
  projectPartnerOrganizationsTable as partnerships,
  projectParticipantsTable as participants,
  projectsTable as projects,
  session,
  user,
} from "@greendex/database/schema";
import {
  type Browser,
  type BrowserContext,
  type Locator,
  type Page,
} from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import { and, count, eq, inArray } from "drizzle-orm";

// MVP artifact privacy: trace/video/screenshots are off, excluding auth bodies
// from traces. URL/value checks report booleans without weakening their matches.
// Automatic DOM snapshots and reporter API diagnostics remain known risks; the
// deep guard is dormant. See #338 (E2E artifact privacy follow-up).
// API-setup exceptions: verified disposable Users, credential accounts, Organizations,
// Projects, Partnerships, a role-only Group Organizer C, and app-owned Participant
// Invitations are inserted in beforeAll. The initial Participant Invitation and
// its replacement are never submitted through the UI: both issue and reissue send
// real SMTP mail. Browser redemption, profile, draft acceptance, join and link
// creation/closure/reopening do not send mail. Mail delivery remains manual/Vitest evidence.
// Case 15 reopens in-browser; a setup-seeded non-editable Claim proves visible refusal.
// Case 203 assigns/revokes Group Organizer scope in-browser without changing roles.
// UI GAP (14): reissue is visible, but cannot be clicked against real SMTP.
import shellMessages from "@/messages/de/shell.json" with { type: "json" };
import participationMessages from "@/messages/en-GB/participations.json" with { type: "json" };

import {
  expectPrivateURL,
  expect,
  test,
  registerPrivateValues,
} from "./fixtures/artifact-privacy";
import { selectCountry as selectSharedCountry } from "./fixtures/country-selector";
import { postSignInWithRateLimitRetry } from "./fixtures/rate-limit-retry";

const suffix = randomUUID();
const names = {
  host: `CT ${suffix} Hosting`,
  partner: `CT ${suffix} Partner A`,
  foreign: `CT ${suffix} Partner B`,
  main: `CT ${suffix} Main`,
  other: `CT ${suffix} Other`,
};
const ids = {
  host: randomUUID(),
  partner: randomUUID(),
  foreign: randomUUID(),
  main: randomUUID(),
  other: randomUUID(),
  partnership: randomUUID(),
  foreignPartnership: randomUUID(),
  otherPartnership: randomUUID(),
  oldInvitation: randomUUID(),
  invitation: randomUUID(),
};
const actors = Object.fromEntries(
  (["H", "P", "F", "T", "U", "V", "Q", "C"] as const).map((code) => [
    code,
    {
      id: randomUUID(),
      name: `CT ${suffix} ${code}`,
      email: `ct-${suffix}-${code.toLowerCase()}@example.invalid`,
      password: randomUUID(),
    },
  ]),
) as Record<
  "H" | "P" | "F" | "T" | "U" | "V" | "Q" | "C",
  {
    id: string;
    name: string;
    email: string;
    password: string;
  }
>;
registerPrivateValues(...Object.values(actors).map((actor) => actor.password));

// App-owned invitation secrets live only in setup and the emailed links.
// The join procedure stores hashes; these fixtures carry the bound secrets.
const invitationSecrets: Record<string, string> = {
  [ids.oldInvitation]: `old-secret-${suffix}`,
  [ids.invitation]: `invitation-secret-${suffix}`,
};
registerPrivateValues(...Object.values(invitationSecrets));
const invitationSecretHash = (invitationId: string) =>
  createHash("sha256").update(invitationSecrets[invitationId]!).digest("hex");
const invitationUrl = (invitationId: string) =>
  `/participant-invitations/${invitationId}?secret=${encodeURIComponent(invitationSecrets[invitationId]!)}`;
type Actor = keyof typeof actors;
const contexts: BrowserContext[] = [];
let sharedLink: string;
let otherLink: string;
let baseline: Awaited<ReturnType<typeof counts>>;
const participantsURL = `/partnerships/${ids.partnership}/participations`;

async function counts() {
  const actorIds = Object.values(actors).map((actor) => actor.id);
  const organizationIds = [ids.host, ids.partner, ids.foreign];
  const projectIds = [ids.main, ids.other];
  const partnershipIds = [
    ids.partnership,
    ids.foreignPartnership,
    ids.otherPartnership,
  ];
  const [
    [users],
    [accounts],
    [sessions],
    [organizations],
    [members],
    [projectRows],
    [partnershipRows],
    [participantRows],
    [profileRows],
    [acceptanceRows],
    [invitationRows],
    [linkRows],
  ] = await Promise.all([
    db.select({ value: count() }).from(user).where(inArray(user.id, actorIds)),
    db
      .select({ value: count() })
      .from(account)
      .where(inArray(account.userId, actorIds)),
    db
      .select({ value: count() })
      .from(session)
      .where(inArray(session.userId, actorIds)),
    db
      .select({ value: count() })
      .from(organization)
      .where(inArray(organization.id, organizationIds)),
    db
      .select({ value: count() })
      .from(member)
      .where(inArray(member.organizationId, organizationIds)),
    db
      .select({ value: count() })
      .from(projects)
      .where(inArray(projects.id, projectIds)),
    db
      .select({ value: count() })
      .from(partnerships)
      .where(inArray(partnerships.id, partnershipIds)),
    db
      .select({ value: count() })
      .from(participants)
      .where(inArray(participants.projectId, projectIds)),
    db
      .select({ value: count() })
      .from(profiles)
      .where(inArray(profiles.userId, actorIds)),
    db
      .select({ value: count() })
      .from(acceptances)
      .where(inArray(acceptances.userId, actorIds)),
    db
      .select({ value: count() })
      .from(entryTokens)
      .where(inArray(entryTokens.id, [ids.oldInvitation, ids.invitation])),
    db
      .select({ value: count() })
      .from(entryTokens)
      .where(inArray(entryTokens.partnershipId, partnershipIds)),
  ]);
  return {
    users: users!.value,
    accounts: accounts!.value,
    sessions: sessions!.value,
    organizations: organizations!.value,
    members: members!.value,
    projects: projectRows!.value,
    partnerships: partnershipRows!.value,
    participants: participantRows!.value,
    profiles: profileRows!.value,
    acceptances: acceptanceRows!.value,
    invitations: invitationRows!.value,
    links: linkRows!.value,
  };
}

async function contextFor(browser: Browser, actor: Actor, baseURL: string) {
  const context = await browser.newContext({
    baseURL,
    reducedMotion: "reduce",
    storageState: { cookies: [], origins: [] },
  });
  contexts.push(context);
  const response = await postSignInWithRateLimitRetry(
    context.request,
    actors[actor].email,
    actors[actor].password,
  );
  expect(response.ok(), `${actor} setup authentication`).toBe(true);
  return context;
}

async function pageFor(browser: Browser, actor: Actor, baseURL: string) {
  return (await contextFor(browser, actor, baseURL)).newPage();
}

async function chooseOverflowAction(page: Page, first: string, second: string) {
  const toolbar = page
    .getByRole("group")
    .and(page.getByTestId("page-action-bar"))
    .filter({ has: page.getByTestId(first) });
  await toolbar.evaluate((element) => {
    element.style.maxWidth = "10rem";
  });
  const trigger = toolbar.getByTestId("page-actions-more");
  await expect(toolbar.getByTestId(first)).toBeVisible();
  await expect(toolbar.getByTestId(second)).toHaveCount(0);
  await trigger.focus();
  await page.keyboard.press("ArrowDown");
  const item = page.getByRole("menu").getByTestId(second);
  await expect(item).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toBeHidden();
  await expect(trigger).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(item).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toBeHidden();
}

async function expectProtectedPageGap(body: Locator) {
  const header = body.locator("..").getByTestId("protected-page-header");
  const content = body.locator(":scope > :visible").first();
  await expect(header).toBeVisible();
  await expect(body).toBeVisible();
  await expect(content).toBeVisible();
  await expect
    .poll(async () => {
      const headerBox = await header.boundingBox();
      const bodyBox = await content.boundingBox();
      return headerBox && bodyBox
        ? bodyBox.y - (headerBox.y + headerBox.height)
        : null;
    })
    .toBe(24);
}

async function openPartnerParticipants(
  page: Page,
  projectId: string,
  partnershipId: string,
) {
  await page.goto("/projects");
  await page.getByTestId("project-scope-partner").click();
  await openProjectPartnership(page, projectId, partnershipId);
}

async function openProjectPartnership(
  page: Page,
  projectId: string,
  partnershipId: string,
) {
  await page
    .locator(`a[href$="/projects/${projectId}"]`)
    .filter({ visible: true })
    .click();
  const workspace = page
    .getByTestId("project-workspace")
    .and(page.locator(`[data-project-id="${projectId}"][data-hydrated="true"]`));
  await expectProtectedPageGap(workspace.getByTestId("protected-page-body"));
  await workspace.getByTestId("coordinate-participants").click();
  await expectPrivateURL(
    page,
    new RegExp(`/partnerships/${partnershipId}/participations$`),
  );
  await expect(page.getByTestId("project-participations")).toBeVisible();
  await expectProtectedPageGap(
    page.getByTestId("project-participations").getByTestId("protected-page-body"),
  );
  // Text-free: the section above is already proven visible; the invitation
  // form interactions below prove the content (no heading-copy assertion).
}

async function selectCountry(page: Page) {
  await selectSharedCountry(
    page.getByRole("combobox", {
      name: participationMessages.participations.participantOnboarding.join
        .country,
      exact: true,
    }),
    "DE",
  );
  await expect(page.getByTestId("participant-country")).toBeFocused();
}

async function join(page: Page, url: string, actor: Actor) {
  await page.goto(url);
  await expect(page.getByTestId("participant-agreement")).toBeVisible();
  await expect(page.getByTestId("participant-agreement")).not.toBeEmpty();
  await page.getByTestId("participant-name").fill(actors[actor].name);
  await selectCountry(page);
  await page.getByTestId("accept-participant-agreement").check();
  await page.getByTestId("join-project").click();
  // Preserve the original full-URL match; only the diagnostic receives a boolean.
  await expectPrivateURL(page, /\/participant$/);
  await expect(page.getByTestId("participant-dashboard")).toHaveAttribute(
    "data-dashboard-state",
    "ready",
  );
}

async function membershipRole(actor: Actor, organizationId: string) {
  return db
    .select({ role: member.role })
    .from(member)
    .where(
      and(
        eq(member.userId, actors[actor].id),
        eq(member.organizationId, organizationId),
      ),
    );
}

async function assertJoined(
  actor: Actor,
  partnerId = ids.partner,
  projectId = ids.main,
) {
  expect(await membershipRole(actor, ids.host)).toEqual([
    {
      role:
        actor === "Q"
          ? `${ORGANIZATION_ROLES.ProjectCoordinator},${ORGANIZATION_ROLES.Participant}`
          : ORGANIZATION_ROLES.Participant,
    },
  ]);
  expect(await membershipRole(actor, partnerId)).toHaveLength(0);
  expect(
    await db
      .select({ country: participants.country })
      .from(participants)
      .where(
        and(
          eq(participants.userId, actors[actor].id),
          eq(participants.projectId, projectId),
          eq(participants.representedOrganizationId, partnerId),
        ),
      ),
  ).toEqual([{ country: "DE" }]);
  expect(
    await db
      .select()
      .from(acceptances)
      .where(eq(acceptances.userId, actors[actor].id)),
  ).toHaveLength(1);
}

// Disable traces for every context in this file, including auth API requests.
test.use({
  storageState: { cookies: [], origins: [] },
  trace: "off",
  screenshot: "off",
  video: "off",
});

test.describe.serial("Participant onboarding journey G2 and 14–19", () => {
  test.beforeAll(async () => {
    baseline = await counts();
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
    const now = new Date();
    await db.insert(organization).values([
      {
        country: "DE",
        id: ids.host,
        name: names.host,
        slug: ids.host,
        createdAt: now,
      },
      {
        country: "DE",
        id: ids.partner,
        name: names.partner,
        slug: ids.partner,
        createdAt: now,
      },
      {
        country: "DE",
        id: ids.foreign,
        name: names.foreign,
        slug: ids.foreign,
        createdAt: now,
      },
    ]);
    await db.insert(member).values([
      {
        id: randomUUID(),
        userId: actors.H.id,
        organizationId: ids.host,
        role: ORGANIZATION_ROLES.OrganizationOwner,
        createdAt: now,
      },
      {
        id: randomUUID(),
        userId: actors.P.id,
        organizationId: ids.partner,
        role: ORGANIZATION_ROLES.OrganizationOwner,
        createdAt: now,
      },
      {
        id: randomUUID(),
        userId: actors.F.id,
        organizationId: ids.foreign,
        role: ORGANIZATION_ROLES.OrganizationOwner,
        createdAt: now,
      },
      {
        id: randomUUID(),
        userId: actors.C.id,
        organizationId: ids.partner,
        role: ORGANIZATION_ROLES.ProjectCoordinator,
        createdAt: now,
      },
    ]);
    await db.insert(projects).values([
      {
        id: ids.main,
        name: names.main,
        organizationId: ids.host,
        startDate: now,
        endDate: now,
        location: "Berlin",
        country: "DE",
      },
      {
        id: ids.other,
        name: names.other,
        organizationId: ids.host,
        startDate: now,
        endDate: now,
        location: "Berlin",
        country: "DE",
      },
    ]);
    await db.insert(partnerships).values([
      { id: ids.partnership, projectId: ids.main, organizationId: ids.partner },
      {
        id: ids.foreignPartnership,
        projectId: ids.main,
        organizationId: ids.foreign,
      },
      {
        id: ids.otherPartnership,
        projectId: ids.other,
        organizationId: ids.partner,
      },
    ]);
    await db.insert(entryTokens).values([
      {
        id: ids.oldInvitation,
        partnershipId: ids.partnership,
        projectId: ids.main,
        email: actors.T.email,
        secretHash: invitationSecretHash(ids.oldInvitation),
        status: "pending",
        expiresAt: new Date(Date.now() + 3_600_000),
        issuedByUserId: actors.P.id,
      },
    ]);
    // Hosting coordinator provisioning has no product UI yet (ADR-0012).
    // Setup-only real Membership, never an invitation or fake acceptance.
    await db.insert(member).values({
      id: randomUUID(),
      organizationId: ids.host,
      userId: actors.Q.id,
      role: ORGANIZATION_ROLES.ProjectCoordinator,
      createdAt: now,
    });
  });

  // Actor state lives in the database, not an open page. Release browser
  // contexts between cases so retained renderers cannot starve the dev server.
  test.afterEach(async () => {
    await Promise.all(contexts.splice(0).map((context) => context.close()));
  });

  test.afterAll(async () => {
    await Promise.all(contexts.splice(0).map((context) => context.close()));
    await db
      .delete(claimsTable)
      .where(eq(claimsTable.partnershipId, ids.otherPartnership));
    await db
      .delete(coordinatorAssignments)
      .where(
        inArray(coordinatorAssignments.partnershipId, [
          ids.partnership,
          ids.foreignPartnership,
          ids.otherPartnership,
        ]),
      );
    await db
      .delete(participants)
      .where(inArray(participants.projectId, [ids.main, ids.other]));
    await db
      .delete(entryTokens)
      .where(inArray(entryTokens.projectId, [ids.main, ids.other]));
    await db
      .delete(partnerships)
      .where(
        inArray(partnerships.id, [
          ids.partnership,
          ids.foreignPartnership,
          ids.otherPartnership,
        ]),
      );
    await db.delete(projects).where(inArray(projects.id, [ids.main, ids.other]));
    await db
      .delete(member)
      .where(
        inArray(member.organizationId, [ids.host, ids.partner, ids.foreign]),
      );
    await db
      .delete(organization)
      .where(inArray(organization.id, [ids.host, ids.partner, ids.foreign]));
    for (const actor of Object.values(actors)) {
      await db.delete(session).where(eq(session.userId, actor.id));
      await db.delete(user).where(eq(user.id, actor.id));
    }
    expect(await counts()).toEqual(baseline);
    expect(
      await db
        .select()
        .from(coordinatorAssignments)
        .where(
          inArray(coordinatorAssignments.partnershipId, [
            ids.partnership,
            ids.foreignPartnership,
            ids.otherPartnership,
          ]),
        ),
    ).toHaveLength(0);
  });

  test("protected page refusals return 403 inside the localized shell", async ({
    browser,
    baseURL,
  }) => {
    const p = await pageFor(browser, "P", baseURL!);
    const report = `/de/projects/${ids.main}/participants`;
    const response = await p.goto(report);
    expect(response?.status()).toBe(403);
    expect(new URL(p.url()).pathname).toBe(report);
    await expect(p.getByTestId("sidebar-nav-projects")).toBeVisible();
    await expect(
      p
        .getByRole("main")
        .getByRole("alert", { name: shellMessages.shell.forbidden.title }),
    ).toBeVisible();
    await expect(p.getByTestId("hosted-participant-report")).toHaveCount(0);

    const h = await pageFor(browser, "H", baseURL!);
    const allowed = await h.goto(report);
    expect(allowed?.status()).toBe(200);
    await expect(h.getByTestId("hosted-participant-report")).toBeVisible();
    await expectProtectedPageGap(
      h.getByTestId("protected-page-body").filter({
        has: h.getByTestId("hosted-participant-report"),
      }),
    );
    for (const id of [ids.partner, ids.foreign]) {
      const group = h.getByTestId(`report-organization-${id}`);
      await expect(group.locator('[data-participant-count="0"]')).toBeVisible();
      await expect(group.locator('[data-completed-count="0"]')).toBeVisible();
      await expect(group.locator('[data-pending-count="0"]')).toBeVisible();
      await expect(group.getByRole("link")).toHaveCount(0);
    }
    expect((await h.goto(`/de${participantsURL}`))?.status()).toBe(403);
    expect(
      (
        await h.goto(`/de/partnerships/${ids.partnership}/participants`)
      )?.status(),
    ).toBe(404);
  });

  test("Host assignment refreshes the report without navigation", async ({
    browser,
    baseURL,
  }) => {
    const projectId = randomUUID();
    const now = new Date();
    await db.insert(projects).values({
      id: projectId,
      name: `CT ${suffix} refresh`,
      organizationId: ids.host,
      startDate: now,
      endDate: now,
      location: "Berlin",
      country: "DE",
    });
    try {
      const page = await pageFor(browser, "H", baseURL!);
      await page.goto(`/projects/${projectId}/participants`);
      const report = page.getByTestId("hosted-participant-report");
      await expect(report.getByTestId("report-empty")).toBeVisible();
      await page.evaluate(() => {
        (window as Window & { reportMarker?: boolean }).reportMarker = true;
      });
      await chooseOverflowAction(page, "new-setup-link", "assign-organization");
      const dialog = page.getByTestId("organization-assignment");
      await dialog
        .getByTestId("partner-organization-picker")
        .getByTestId("entity-combobox-trigger")
        .click();
      const popup = page.locator('[data-slot="popover-content"][data-open]');
      await popup.getByTestId("entity-search").fill(ids.partner);
      await popup
        .locator(`[role="option"][data-entity-id="${ids.partner}"]`)
        .click();
      await dialog.getByTestId("assign-partnership").click();
      await expect(dialog).toHaveCount(0);
      await expect(
        report.getByTestId(`report-organization-${ids.partner}`),
      ).toBeVisible();
      await expect(
        report.locator(`[data-partner-name="${names.partner}"]`),
      ).toBeVisible();
      await expect(report.getByTestId("report-empty")).toHaveCount(0);
      expect(
        await page.evaluate(
          () => (window as Window & { reportMarker?: boolean }).reportMarker,
        ),
      ).toBe(true);
    } finally {
      await db.delete(partnerships).where(eq(partnerships.projectId, projectId));
      await db.delete(projects).where(eq(projects.id, projectId));
    }
  });

  test("an unassigned coordinator receives a Claim denial in the shell", async ({
    browser,
    baseURL,
  }) => {
    const page = await pageFor(browser, "C", baseURL!);
    const path = `/de/partnerships/${ids.partnership}/claim`;
    expect((await page.goto(path))?.status()).toBe(403);
    expect(new URL(page.url()).pathname).toBe(path);
    await expect(page.getByTestId("sidebar-nav-projects")).toBeVisible();
    await expect(
      page
        .getByRole("main")
        .getByRole("alert", { name: shellMessages.shell.forbidden.title }),
    ).toBeVisible();
  });

  test("switching active Organization changes workspace access", async ({
    browser,
    baseURL,
  }) => {
    const membershipId = randomUUID();
    await db.insert(member).values({
      id: membershipId,
      userId: actors.P.id,
      organizationId: ids.host,
      role: ORGANIZATION_ROLES.OrganizationOwner,
      createdAt: new Date(),
    });
    try {
      const page = await pageFor(browser, "P", baseURL!);
      const select = (organizationId: string) =>
        page.request.post("/api/auth/organization/set-active", {
          headers: { Origin: baseURL! },
          data: { organizationId },
        });
      expect((await select(ids.partner)).ok()).toBe(true);
      expect((await page.goto(participantsURL))?.status()).toBe(200);
      expect((await select(ids.host)).ok()).toBe(true);
      expect((await page.goto(participantsURL))?.status()).toBe(403);
      expect((await select(ids.partner)).ok()).toBe(true);
      expect((await page.goto(participantsURL))?.status()).toBe(200);
    } finally {
      await db.delete(member).where(eq(member.id, membershipId));
    }
  });

  test("a rendered Partner link falls back to a denied document after switching Organization", async ({
    browser,
    baseURL,
  }) => {
    const membershipId = randomUUID();
    await db.insert(member).values({
      id: membershipId,
      userId: actors.P.id,
      organizationId: ids.host,
      role: ORGANIZATION_ROLES.OrganizationOwner,
      createdAt: new Date(),
    });
    try {
      const page = await pageFor(browser, "P", baseURL!);
      const select = (organizationId: string) =>
        page.request.post("/api/auth/organization/set-active", {
          headers: { Origin: baseURL! },
          data: { organizationId },
        });
      expect((await select(ids.partner)).ok()).toBe(true);
      await page.goto(`/de/projects/${ids.main}`);
      const target = `/de${participantsURL}`;
      const link = page.locator(`a[href="${target}"]`).filter({ visible: true });
      await expect(link).toBeVisible();
      expect((await select(ids.host)).ok()).toBe(true);

      let documentNavigations = 0;
      let documentStatus: number | undefined;
      let documentRedirected = false;
      page.on("request", (request) => {
        if (
          request.isNavigationRequest() &&
          request.resourceType() === "document"
        )
          documentNavigations++;
      });
      page.on("response", (response) => {
        const request = response.request();
        if (
          request.isNavigationRequest() &&
          request.resourceType() === "document"
        ) {
          documentStatus = response.status();
          documentRedirected = request.redirectedFrom() !== null;
        }
      });
      await link.click();
      await expect.poll(() => new URL(page.url()).pathname).toBe(target);
      await expect(page.getByTestId("sidebar-nav-projects")).toBeVisible();
      await expect(
        page
          .getByRole("main")
          .getByRole("alert", { name: shellMessages.shell.forbidden.title }),
      ).toBeVisible();
      await expect(page.getByTestId("project-participations")).toHaveCount(0);
      await expect(page.getByTestId("participation-add")).toHaveCount(0);
      await expect(page.getByTestId("project-workspace")).toHaveCount(0);
      await expect(page).not.toHaveTitle(new RegExp(names.main));
      await expect(page.locator('nav[data-slot="breadcrumb"]')).toHaveCount(0);
      expect(documentNavigations).toBe(1);
      expect(documentStatus).toBe(403);
      expect(documentRedirected).toBe(false);
    } finally {
      await db.delete(member).where(eq(member.id, membershipId));
    }
  });

  test("G2 T saves a profile and sees the development draft without joining", async ({
    browser,
    baseURL,
  }) => {
    const page = await pageFor(browser, "T", baseURL!);
    await page.goto("/participant");
    await page.getByTestId("participant-profile-name").fill(actors.T.name);
    await page.getByTestId("save-participant-profile").click();
    await expect(page.getByTestId("participant-dashboard")).toHaveAttribute(
      "data-dashboard-state",
      "agreement",
    );
    await expect(page.getByTestId("participant-agreement")).not.toBeEmpty();
    await expect(page.getByTestId("accept-agreement")).toBeDisabled();
    expect(
      await db.select().from(profiles).where(eq(profiles.userId, actors.T.id)),
    ).toHaveLength(1);
    expect(
      await db
        .select()
        .from(participants)
        .where(eq(participants.userId, actors.T.id)),
    ).toHaveLength(0);
    expect(
      await db
        .select()
        .from(acceptances)
        .where(eq(acceptances.userId, actors.T.id)),
    ).toHaveLength(0);
  });

  test("14 setup-issued Participant Invitation rotates before redemption; old refuses", async ({
    browser,
    baseURL,
  }) => {
    const p = await pageFor(browser, "P", baseURL!);
    await openPartnerParticipants(p, ids.main, ids.partnership);
    await p.getByTestId("invite-person-email").click();
    await expect(p.getByTestId("send-participant-invitation")).toBeVisible();
    await p.keyboard.press("Escape");
    await expect(p.getByTestId("send-participant-invitation")).toBeHidden();
    await p.getByTestId("participation-tab-invitations").click();
    await expect(
      p
        .getByTestId(`participant-invitation-${ids.oldInvitation}`)
        .getByTestId("reissue-participant-invitation"),
    ).toBeVisible();
    // Reissue UI sends mail. Rotate app-owned invitation records in setup instead.
    await db
      .update(entryTokens)
      .set({ status: "revoked" })
      .where(eq(entryTokens.id, ids.oldInvitation));
    await db.insert(entryTokens).values({
      id: ids.invitation,
      partnershipId: ids.partnership,
      projectId: ids.main,
      email: actors.T.email,
      secretHash: invitationSecretHash(ids.invitation),
      status: "pending",
      expiresAt: new Date(Date.now() + 3_600_000),
      issuedByUserId: actors.P.id,
    });
    await p.reload();
    await p.getByTestId("participation-tab-invitations").click();
    // Text-free: the Reissue control below proves the revoked state (no toast copy).
    await expect(
      p
        .getByTestId(`participant-invitation-${ids.invitation}`)
        .getByTestId("reissue-participant-invitation"),
    ).toBeVisible();
    const t = await pageFor(browser, "T", baseURL!);
    const projectParticipationIdentities = () =>
      db
        .select({
          id: participants.id,
          userId: participants.userId,
          representedOrganizationId: participants.representedOrganizationId,
        })
        .from(participants)
        .where(eq(participants.projectId, ids.main))
        .orderBy(participants.id);
    const beforeRefusal = await projectParticipationIdentities();
    await t.goto(invitationUrl(ids.oldInvitation));
    await t.getByTestId("participant-name").fill(actors.T.name);
    await selectCountry(t);
    await t.getByTestId("accept-participant-agreement").check();
    await t.getByTestId("join-project").click();
    // Error centralization: join uses the participantInvitationClosed factory copy.
    await expect(t.locator("form").getByRole("alert")).toBeVisible();
    expect(await projectParticipationIdentities()).toEqual(beforeRefusal);
    expect(
      await db
        .select()
        .from(participants)
        .where(eq(participants.userId, actors.T.id)),
    ).toHaveLength(0);
    await t.goto(invitationUrl(ids.invitation));
    await expect(t.getByTestId("join-project")).toBeVisible();
  });

  test("15 P creates a shareable link, closes it and reopens it in-browser", async ({
    browser,
    baseURL,
  }) => {
    const longInvitationId = randomUUID();
    const longEmail = `${"a".repeat(60)}@example.invalid`;
    await db.insert(entryTokens).values({
      id: longInvitationId,
      partnershipId: ids.partnership,
      projectId: ids.main,
      email: longEmail,
      secretHash: createHash("sha256").update(randomUUID()).digest("hex"),
      status: "pending",
      expiresAt: new Date(Date.now() + 3_600_000),
      issuedByUserId: actors.P.id,
    });
    const p = await pageFor(browser, "P", baseURL!);
    await p.setViewportSize({ width: 320, height: 800 });
    await openPartnerParticipants(p, ids.main, ids.partnership);
    const tabs = p.getByRole("tab");
    await expect(tabs).toHaveCount(4);
    for (const [index, key] of (
      ["participations", "invitations", "organizers", "duplicates"] as const
    ).entries()) {
      await expect(tabs.nth(index)).toHaveAttribute(
        "data-testid",
        `participation-tab-${key}`,
      );
      await expect(tabs.nth(index)).toBeVisible();
    }
    await expect(tabs.first()).toHaveAttribute("aria-selected", "true");
    await p.getByTestId("add-registered-person").click();
    await expect(
      p.getByRole("dialog").getByTestId("participation-user-picker"),
    ).toBeVisible();
    await p.keyboard.press("Escape");
    await expect(p.getByRole("dialog")).toBeHidden();
    const participations = p.getByTestId("project-participations");
    await chooseOverflowAction(p, "add-registered-person", "invite-person-email");
    await expect(p.getByTestId("participant-invitation-email")).toBeVisible();
    await p.keyboard.press("Escape");
    await expect(participations.getByTestId("page-actions-more")).toBeFocused();
    await p.getByTestId("participation-tab-invitations").click();
    const longRow = p.getByTestId(`participant-invitation-${longInvitationId}`);
    const reissue = longRow.getByTestId("reissue-participant-invitation");
    await expect(reissue).toBeVisible();
    await expect(reissue).toHaveAttribute(
      "aria-describedby",
      `invitation-${longInvitationId}`,
    );
    expect(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await p.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await p.getByTestId("participation-tab-invitations").click();
    await p.getByTestId("create-registration-link").click();
    // Text-free: the created link input carries a value (functional proof).
    await expect(p.locator("#new-participant-link")).not.toBeEmpty();
    sharedLink = await p.locator("#new-participant-link").inputValue();
    await p.getByTestId("copy-new-registration-link").click();
    expect(
      (await p.evaluate(() => navigator.clipboard.readText())) === sharedLink,
    ).toBe(true);
    const id = new URL(sharedLink).pathname.split("/").at(-1)!;
    await p
      .getByTestId(`registration-link-${id}`)
      .getByTestId("close-registration-link")
      .click();
    // Text-free: link row carries the closed state (stable id, not copy).
    await expect(
      p.locator(
        `[data-testid="registration-link-${id}"][data-link-open="false"]`,
      ),
    ).toBeVisible();
    const u = await pageFor(browser, "U", baseURL!);
    await u.goto(sharedLink);
    await u.getByTestId("participant-name").fill(actors.U.name);
    await selectCountry(u);
    await u.getByTestId("accept-participant-agreement").check();
    await u.getByTestId("join-project").click();
    // Error centralization: join uses the registrationLinkClosed factory copy.
    await expect(u.locator("form").getByRole("alert")).toBeVisible();
    expect(
      await db
        .select()
        .from(participants)
        .where(eq(participants.userId, actors.U.id)),
    ).toHaveLength(0);
    await p
      .getByTestId(`registration-link-${id}`)
      .getByTestId("reopen-registration-link")
      .click();
    // Text-free: link row carries the reopened state (DB pending-check below covers value).
    await expect(
      p.locator(`[data-testid="registration-link-${id}"][data-link-open="true"]`),
    ).toBeVisible();
    const row = p.locator(`[data-testid="registration-link-${id}"]`);
    // Text-free: row state attribute (same row located by stable test id above).
    await expect(row).toHaveAttribute("data-link-open", "true");
    expect(
      (await db.select().from(entryTokens).where(eq(entryTokens.id, id)))[0]
        ?.status,
    ).toBe("pending");
    await p.reload();
    const invitationTab = p
      .getByRole("tablist")
      .getByRole("tab")
      .and(p.getByTestId("participation-tab-invitations"));
    await expect(invitationTab).toHaveCount(1);
    await expect(invitationTab).toBeVisible();
    await expect(invitationTab).toBeEnabled();
    await invitationTab.click();
    await expect(
      p
        .getByTestId(`registration-link-${id}`)
        .getByTestId("close-registration-link"),
    ).toBeVisible();
  });

  test("15 non-editable Claim visibly refuses reopening a closed registration link", async ({
    browser,
    baseURL,
  }) => {
    const p = await pageFor(browser, "P", baseURL!);
    // Isolate control coverage from the intermittently stuck Project-detail → desk
    // navigation seam; the existing journey tests still exercise that navigation.
    await p.goto(`/partnerships/${ids.otherPartnership}/participations`);
    await expect(p.getByTestId("project-participations")).toBeVisible();
    await p.getByTestId("participation-tab-invitations").click();
    await p.getByTestId("create-registration-link").click();
    // Text-free: the created link input carries a value (functional proof).
    await expect(p.locator("#new-participant-link")).not.toBeEmpty();
    const url = await p.locator("#new-participant-link").inputValue();
    const id = new URL(url).pathname.split("/").at(-1)!;
    await p
      .getByTestId(`registration-link-${id}`)
      .getByTestId("close-registration-link")
      .click();
    // Text-free: link row carries the closed state (DB revoked-check below covers value).
    await expect(
      p.locator(
        `[data-testid="registration-link-${id}"][data-link-open="false"]`,
      ),
    ).toBeVisible();
    // API-setup exception: the unrelated Partnership's Claim lock is a refusal precondition.
    await db.insert(claimsTable).values({
      partnershipId: ids.otherPartnership,
      status: "submitted",
      reimbursementAmountEur: "100.00",
    });
    try {
      await p
        .getByTestId(`registration-link-${id}`)
        .getByTestId("reopen-registration-link")
        .click();
      await expect(
        p.locator('[role="alert"]:not(#__next-route-announcer__)'),
      ).toBeVisible();
      // Text-free: link row carries the closed state (stable id + DB proof below).
      await expect(
        p.locator(
          `[data-testid="registration-link-${id}"][data-link-open="false"]`,
        ),
      ).toBeVisible();
      expect(
        (await db.select().from(entryTokens).where(eq(entryTokens.id, id)))[0]
          ?.status,
      ).toBe("revoked");
    } finally {
      await db
        .delete(claimsTable)
        .where(eq(claimsTable.partnershipId, ids.otherPartnership));
    }
  });

  test("16 T joins through the replacement Participant Invitation", async ({
    browser,
    baseURL,
  }) => {
    const t = await pageFor(browser, "T", baseURL!);
    await join(t, invitationUrl(ids.invitation), "T");
    await assertJoined("T");
  });

  test("17 U and V independently join through the genuine shareable link", async ({
    browser,
    baseURL,
  }) => {
    for (const actor of ["U", "V"] as const) {
      const page = await pageFor(browser, actor, baseURL!);
      await join(page, sharedLink, actor);
      await assertJoined(actor);
    }
  });

  test("18 joined T and U see own Project; P sees only Partner A, F cannot see them", async ({
    browser,
    baseURL,
  }) => {
    const h = await pageFor(browser, "H", baseURL!);
    await h.goto(`/projects/${ids.main}/participants`);
    const group = h.getByTestId(`report-organization-${ids.partner}`);
    const reportHeader = h
      .getByTestId("hosted-participant-report")
      .getByTestId("participation-project-header");
    await expect(h.getByTestId("new-setup-link")).toBeVisible();
    await expect(h.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(reportHeader.getByRole("heading", { level: 2 })).toHaveCount(1);
    await expect(
      reportHeader.getByTestId("project-context-facts").locator("dt"),
    ).toHaveCount(4);
    await expect(
      reportHeader.getByTestId("project-metrics").locator("dd"),
    ).toHaveCount(2);
    await expect(reportHeader.locator("[data-project-name]")).toHaveAttribute(
      "data-project-name",
      names.main,
    );
    await expect(
      reportHeader.locator(`[data-partner-name="${names.partner}"]`),
    ).toBeVisible();
    await expect(reportHeader.locator("[data-host-name]")).toHaveCount(0);
    await expect(
      reportHeader.locator(`[data-partner-name="${names.foreign}"]`),
    ).toBeVisible();
    await expect(reportHeader.locator("[data-metric-value]")).toHaveCount(2);
    expect(
      await reportHeader
        .locator("[data-metric-value]")
        .evaluateAll((elements) =>
          elements.map((element) =>
            Number(element.getAttribute("data-metric-value")),
          ),
        ),
    ).toEqual([3, 2]);
    await expect(h.getByRole("tablist")).toHaveCount(0);
    await expect(group.locator('[data-participant-count="3"]')).toBeVisible();
    await expect(group.getByRole("listitem")).toHaveCount(3);
    const pendingId = randomUUID();
    await db.insert(participants).values({
      id: pendingId,
      projectId: ids.main,
      representedOrganizationId: ids.partner,
      displayName: `CT ${suffix} pending`,
    });
    try {
      await h.reload();
      await expect(group.locator('[data-completed-count="3"]')).toBeVisible();
      await expect(group.locator('[data-pending-count="1"]')).toBeVisible();
    } finally {
      await db.delete(participants).where(eq(participants.id, pendingId));
    }
    await h.reload();
    const reportCards = group.getByRole("listitem");
    await expect(reportCards).toHaveCount(3);
    const disclosureSelector =
      ':is(h3, dd) > span > bdi[aria-hidden="true"] ~ button[data-slot="popover-trigger"][aria-haspopup="dialog"]';
    const popup = h
      .getByRole("dialog")
      .and(h.locator('[data-slot="popover-content"][data-open]'));
    for (const card of await reportCards.all()) {
      await expect(
        card
          .getByRole("button", { includeHidden: true })
          .and(card.locator(`:not(${disclosureSelector})`)),
      ).toHaveCount(0);
      await expect(card.getByRole("link", { includeHidden: true })).toHaveCount(
        0,
      );
      for (const trigger of await card.locator(disclosureSelector).all()) {
        expect(
          await trigger.evaluate((button) => {
            const clipped = button.parentElement?.querySelector(":scope > bdi");
            return clipped != null && clipped.scrollWidth > clipped.clientWidth;
          }),
          "the disclosure follows a clipped participant value",
        ).toBe(true);
        await trigger.click();
        try {
          const valueSelector = ":scope > bdi:only-child";
          await expect
            .poll(() => popup.locator(valueSelector).first().isVisible(), {
              message: "the disclosed value is visible",
            })
            .toBe(true);
          expect(
            await trigger.evaluate((button, selector) => {
              const disclosed = document.getElementById(
                button.getAttribute("aria-controls") ?? "",
              );
              const value = disclosed?.querySelector(selector);
              return (
                disclosed?.hasAttribute("data-open") === true &&
                value != null &&
                value.childElementCount === 0 &&
                value.id !== "" &&
                disclosed.getAttribute("aria-labelledby") === value.id
              );
            }, valueSelector),
            "the linked popover contains only its accessible label and no actions",
          ).toBe(true);
        } finally {
          await h.keyboard.press("Escape");
        }
        await expect(popup).toHaveCount(0);
      }
    }
    await expect(
      h
        .getByTestId(`report-organization-${ids.foreign}`)
        .locator('[data-participant-count="0"]'),
    ).toBeVisible();
    await expect(
      h
        .getByTestId(`report-organization-${ids.foreign}`)
        .getByTestId("report-group-empty"),
    ).toBeVisible();
    for (const actor of ["T", "U"] as const) {
      const page = await pageFor(browser, actor, baseURL!);
      await page.goto("/participant");
      await expect(page.getByTestId("participant-dashboard")).toHaveAttribute(
        "data-dashboard-state",
        "ready",
      );
      await expect(
        page.getByTestId(`participant-project-${ids.main}`),
      ).toBeVisible();
    }
    const p = await pageFor(browser, "P", baseURL!);
    await openPartnerParticipants(p, ids.main, ids.partnership);
    const joined = p.locator('[data-testid="joined-participants"]');
    const partnerHeader = p.getByTestId("participation-project-header");
    const pageHeader = p
      .getByTestId("project-participations")
      .locator("header")
      .first();
    await expect(p.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(partnerHeader.getByRole("heading", { level: 2 })).toHaveCount(1);
    await expect(
      partnerHeader.getByTestId("project-context-facts").locator("dt"),
    ).toHaveCount(4);
    await expect(pageHeader.getByTestId("add-registered-person")).toHaveCount(1);
    await expect(partnerHeader.getByTestId("add-registered-person")).toHaveCount(
      0,
    );
    await expect(partnerHeader.locator("[data-project-name]")).toHaveAttribute(
      "data-project-name",
      names.main,
    );
    await expect(partnerHeader.locator("[data-host-name]")).toHaveAttribute(
      "data-host-name",
      names.host,
    );
    await expect(partnerHeader.locator("[data-partner-name]")).toHaveCount(0);
    await expect(partnerHeader.locator("[data-metric-value]")).toHaveCount(0);
    // Text-free: all three join flows above acted uniquely; row count proves all landed.
    await expect(
      joined.locator('li[data-testid^="joined-participant-"]'),
    ).toHaveCount(3);
    await expect(joined.getByRole("textbox")).toHaveCount(0);
    await expect(joined.getByRole("combobox")).toHaveCount(0);
    for (const card of await joined.getByRole("listitem").all()) {
      const title = card.getByRole("heading", { level: 3 });
      const titleId = await title.getAttribute("id");
      expect(titleId).toBeTruthy();
      const details = card.getByTestId(/^participant-details-/);
      const remove = card.getByTestId(/^remove-participation-/);
      await expect(details).toHaveRole("link");
      await expect(remove).toHaveRole("button");
      for (const action of [details, remove]) {
        await expect(action).toBeVisible();
        await expect(action).toHaveAccessibleName(/\S/);
        await expect(action).toHaveAttribute("aria-describedby", titleId!);
        await expect(action).toHaveAccessibleDescription(/.+/);
        expect(await action.getAttribute("aria-label")).toBeNull();
      }
    }
    const cards = joined.getByRole("listitem");
    for (const [width, columns] of [
      [320, 1],
      [1050, 2],
      [1500, 3],
      [1200, 2],
    ] as const) {
      await p.setViewportSize({ width, height: 900 });
      await expect
        .poll(async () => {
          const boxes = await Promise.all(
            (await cards.all()).map((card) => card.boundingBox()),
          );
          return new Set(boxes.map((box) => Math.round(box!.x))).size;
        })
        .toBe(columns);
      expect(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
      if (width === 320) {
        const trigger = await p
          .getByTestId("add-registered-person")
          .boundingBox();
        const container = await pageHeader.boundingBox();
        expect(trigger).not.toBeNull();
        expect(container).not.toBeNull();
        expect(trigger!.x).toBeGreaterThanOrEqual(container!.x);
        expect(trigger!.x + trigger!.width).toBeLessThanOrEqual(
          container!.x + container!.width,
        );
        expect(trigger!.y).toBeGreaterThanOrEqual(container!.y);
        expect(trigger!.y + trigger!.height).toBeLessThanOrEqual(
          container!.y + container!.height,
        );
      }
    }
    const german = await pageFor(browser, "P", baseURL!);
    await german.setViewportSize({ width: 320, height: 900 });
    await german.goto(`/de${participantsURL}`);
    const germanTrigger = await german
      .getByTestId("add-registered-person")
      .boundingBox();
    const germanCard = await german
      .getByTestId("project-participations")
      .locator("header")
      .first()
      .boundingBox();
    expect(germanTrigger).not.toBeNull();
    expect(germanCard).not.toBeNull();
    expect(germanTrigger!.x).toBeGreaterThanOrEqual(germanCard!.x);
    expect(germanTrigger!.x + germanTrigger!.width + 4).toBeLessThanOrEqual(
      germanCard!.x + germanCard!.width,
    );
    expect(germanTrigger!.y).toBeGreaterThanOrEqual(germanCard!.y);
    expect(germanTrigger!.y + germanTrigger!.height).toBeLessThanOrEqual(
      germanCard!.y + germanCard!.height,
    );
    const beforeToggle = await Promise.all(
      (await cards.all()).map((card) => card.boundingBox()),
    );
    await p.getByRole("banner").locator('[data-slot="sidebar-trigger"]').click();
    await expect
      .poll(async () => {
        const boxes = await Promise.all(
          (await cards.all()).map((card) => card.boundingBox()),
        );
        return boxes[0]!.width !== beforeToggle[0]!.width;
      })
      .toBe(true);
    await expect
      .poll(async () => {
        const boxes = await Promise.all(
          (await cards.all()).map((card) => card.boundingBox()),
        );
        return new Set(boxes.map((box) => Math.round(box!.x))).size;
      })
      .toBe(3);
    const details = joined
      .locator('a[data-testid^="participant-details-"]')
      .first();
    const detailHref = await details.getAttribute("href");
    expect(detailHref).toMatch(
      new RegExp(`/partnerships/${ids.partnership}/participations/[^/]+$`),
    );
    await details.click();
    await expect(
      p.locator(`nav[aria-label="breadcrumb"] a[href$="${participantsURL}"]`),
    ).toBeVisible();
    expect((await h.goto(detailHref!))?.status()).toBe(403);
    expect(
      (
        await h.goto(detailHref!.replace("/participations/", "/participants/"))
      )?.status(),
    ).toBe(404);
    const f = await pageFor(browser, "F", baseURL!);
    await openPartnerParticipants(f, ids.main, ids.foreignPartnership);
    // Text-free: empty-state hook proves F sees nobody (denied scope).
    await expect(
      f.locator('[data-testid="joined-participants-empty"]'),
    ).toBeVisible();
    await f.goto(participantsURL);
    await expect(
      f.locator('[role="alert"]:not(#__next-route-announcer__)'),
    ).toBeVisible({
      timeout: 90_000,
    });
    // Text-free: the scope-denied alert above proves F sees no participant data.
  });

  test("large joined list filters names, emails, and agreement status", async ({
    browser,
    baseURL,
  }) => {
    const rows = Array.from({ length: 4 }, (_, index) => ({
      id: randomUUID(),
      projectId: ids.main,
      representedOrganizationId: ids.partner,
      displayName: `Filter Person ${index} ${suffix}`,
      email: `filter-${index}-${suffix}@example.invalid`,
    }));
    try {
      await db.insert(participants).values(rows);
      const p = await pageFor(browser, "P", baseURL!);
      await p.goto(participantsURL);
      const joined = p.getByTestId("joined-participants");
      const search = joined.getByTestId("joined-participant-search");
      const agreement = joined.getByTestId("joined-participant-agreement");
      await expect(joined.getByRole("listitem")).toHaveCount(7);
      await search.fill("Filter Person 0");
      await expect(joined.getByRole("listitem")).toHaveCount(1);
      await expect(
        joined.getByTestId(`joined-participant-${rows[0]!.id}`),
      ).toBeVisible();
      await search.fill(`filter-1-${suffix}@example.invalid`);
      await expect(joined.getByRole("listitem")).toHaveCount(1);
      await expect(
        joined.getByTestId(`joined-participant-${rows[1]!.id}`),
      ).toBeVisible();
      await search.fill("");
      await agreement.selectOption("missing");
      await expect(joined.getByRole("listitem")).toHaveCount(4);
      await search.fill("Filter Person 0");
      await expect(joined.getByRole("listitem")).toHaveCount(1);
      await agreement.selectOption("current");
      await expect(joined.getByRole("listitem")).toHaveCount(1);
      await expect(joined.getByRole("heading", { level: 3 })).toHaveCount(0);
      await search.fill("");
      await expect(joined.getByRole("listitem")).toHaveCount(3);
    } finally {
      await db.delete(participants).where(
        inArray(
          participants.id,
          rows.map((row) => row.id),
        ),
      );
    }
  });

  test("19 cross-Partnership refusal, distinct Project, and Q Hosting coordinator role preservation", async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(120_000); // Three independent actor flows and the Organization Invitation handshake.
    const f = await pageFor(browser, "F", baseURL!);
    await openPartnerParticipants(f, ids.main, ids.foreignPartnership);
    await f.getByTestId("participation-tab-invitations").click();
    await f.getByTestId("create-registration-link").click();
    // Text-free: the created link input carries a value (functional proof).
    await expect(f.locator("#new-participant-link")).not.toBeEmpty();
    const foreignLink = await f.locator("#new-participant-link").inputValue();
    const t = await pageFor(browser, "T", baseURL!);
    await t.goto(foreignLink);
    await t.getByTestId("participant-name").fill(actors.T.name);
    await selectCountry(t);
    await t.getByTestId("accept-participant-agreement").check();
    await t.getByTestId("join-project").click();
    // Error centralization: join uses the joinedOtherPartner factory copy.
    await expect(t.locator("form").getByRole("alert")).toBeVisible();
    expect(
      await db
        .select()
        .from(participants)
        .where(
          and(
            eq(participants.userId, actors.T.id),
            eq(participants.projectId, ids.main),
            eq(participants.representedOrganizationId, ids.partner),
          ),
        ),
    ).toHaveLength(1);
    expect(
      await db
        .select()
        .from(participants)
        .where(
          and(
            eq(participants.userId, actors.T.id),
            eq(participants.representedOrganizationId, ids.foreign),
          ),
        ),
    ).toHaveLength(0);

    // Separate Project's shareable link: P creates it in the browser, T joins it.
    const p = await pageFor(browser, "P", baseURL!);
    await openPartnerParticipants(p, ids.other, ids.otherPartnership);
    await p.getByTestId("participation-tab-invitations").click();
    await p.getByTestId("create-registration-link").click();
    // Text-free: the created link input carries a value (functional proof).
    await expect(p.locator("#new-participant-link")).not.toBeEmpty();
    otherLink = await p.locator("#new-participant-link").inputValue();
    await t.goto(otherLink);
    await t.getByTestId("participant-name").fill(actors.T.name);
    await selectCountry(t);
    await t.getByTestId("accept-participant-agreement").check();
    await t.getByTestId("join-project").click();
    // Preserve the original full-URL match; only the diagnostic receives a boolean.
    await expectPrivateURL(t, /\/participant$/);
    await expect(t.getByTestId("participant-dashboard")).toHaveAttribute(
      "data-dashboard-state",
      "ready",
    );
    await expect(t.getByTestId(`participant-project-${ids.other}`)).toBeVisible();
    await assertJoined("T", ids.partner, ids.other);

    const q = await pageFor(browser, "Q", baseURL!);
    expect(await membershipRole("Q", ids.host)).toEqual([
      { role: ORGANIZATION_ROLES.ProjectCoordinator },
    ]);
    await join(q, sharedLink, "Q");
    await assertJoined("Q");
  });

  test("203 P assigns and revokes C's Group Organizer scope without changing Membership roles", async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(120_000); // Owner action plus independent coordinator access checks.
    const p = await pageFor(browser, "P", baseURL!);
    await p.goto(participantsURL);
    for (const width of [320, 480, 768]) {
      await p.setViewportSize({ width, height: 900 });
      const list = p.getByRole("tablist");
      const tabs = list.getByRole("tab");
      await expect(tabs).toHaveCount(4);
      for (let index = 0; index < 4; index++) {
        const tab = tabs.nth(index);
        await tab.click();
        await expect(tab).toHaveAttribute("aria-selected", "true");
        expect(
          await tab.evaluate((element) => {
            const list = element.closest('[role="tablist"]')!;
            const rect = element.getBoundingClientRect();
            const bounds = list.getBoundingClientRect();
            const siblings = Array.from(list.querySelectorAll('[role="tab"]'));
            const noOverlap = siblings.every((other) => {
              if (other === element) return true;
              const otherRect = other.getBoundingClientRect();
              return (
                rect.right <= otherRect.left + 1 ||
                otherRect.right <= rect.left + 1 ||
                rect.bottom <= otherRect.top + 1 ||
                otherRect.bottom <= rect.top + 1
              );
            });
            const root = list.parentElement!;
            return (
              rect.left >= bounds.left - 1 &&
              rect.right <= bounds.right + 1 &&
              rect.left >= -1 &&
              rect.right <= innerWidth + 1 &&
              rect.top >= bounds.top - 1 &&
              rect.bottom <= bounds.bottom + 1 &&
              list.scrollWidth <= list.clientWidth + 1 &&
              list.scrollHeight <= list.clientHeight + 1 &&
              root.scrollWidth <= root.clientWidth + 1 &&
              root.scrollHeight <= root.clientHeight + 1 &&
              getComputedStyle(element, "::after").opacity === "1" &&
              noOverlap
            );
          }),
        ).toBe(true);
      }
      await tabs.first().focus();
      await p.keyboard.press("ArrowRight");
      await expect(tabs.nth(1)).toBeFocused();
      await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "false");
      await p.keyboard.press("Enter");
      await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
      const selectedTab = list.getByRole("tab", { selected: true });
      await expect(selectedTab).toHaveAttribute("aria-controls", /\S+/);
      const panelId = await selectedTab.evaluate((element) =>
        CSS.escape(element.getAttribute("aria-controls")!),
      );
      const panel = p.getByRole("tabpanel").and(p.locator(`#${panelId}`));
      await expect(panel).toBeVisible();
      await expect(panel).not.toHaveAttribute("inert", /.*/);
      await expect(panel).toHaveAttribute(
        "aria-labelledby",
        (await selectedTab.getAttribute("id"))!,
      );
      const listBounds = await list.boundingBox();
      const panelBounds = await panel.boundingBox();
      expect(panelBounds!.y).toBeGreaterThanOrEqual(
        listBounds!.y + listBounds!.height - 1,
      );
    }
    await p.setViewportSize({ width: 320, height: 900 });
    await p.getByTestId("participation-tab-organizers").click();
    const target = p.getByTestId("group-organizer-select");
    await expect(target).toBeVisible();
    await target.click();
    const popup = p.locator('[data-slot="select-content"]:visible');
    await expect(popup).toBeVisible();
    const popupBounds = await popup.boundingBox();
    console.log("320px organizer popup bounds", popupBounds);
    expect(popupBounds!.x).toBeGreaterThanOrEqual(0);
    expect(popupBounds!.x + popupBounds!.width).toBeLessThanOrEqual(320);
    const options = popup.getByRole("option");
    expect(await options.count()).toBeGreaterThan(1);
    for (const option of await options.all()) {
      await expect(option).toBeVisible();
      const bounds = await option.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        return {
          left: rect.left,
          right: rect.right,
          scrollWidth: element.scrollWidth,
          clientWidth: element.clientWidth,
        };
      });
      console.log("320px organizer option bounds", bounds);
      expect(bounds.left).toBeGreaterThanOrEqual(0);
      expect(bounds.right).toBeLessThanOrEqual(320);
      expect(bounds.scrollWidth).toBeLessThanOrEqual(bounds.clientWidth);
    }
    await options.first().click();
    await target.click();
    const selectedPopupBounds = await popup.boundingBox();
    expect(selectedPopupBounds!.x).toBeGreaterThanOrEqual(0);
    expect(
      selectedPopupBounds!.x + selectedPopupBounds!.width,
    ).toBeLessThanOrEqual(320);
    await p.getByTestId(`group-organizer-option-${actors.C.id}`).click();
    const c = await pageFor(browser, "C", baseURL!);
    const teamPath = "/de/organization/team";
    expect((await c.goto(teamPath))?.status()).toBe(403);
    expect(new URL(c.url()).pathname).toBe(teamPath);
    await expect(
      c.getByRole("main").getByRole("alert", {
        name: shellMessages.shell.forbidden.title,
      }),
    ).toBeVisible();
    await expect(c.getByTestId("staff-members")).toHaveCount(0);
    await expect(
      c.locator('[data-slot="sidebar-group"][data-navigation-section]:visible'),
    ).toHaveCount(1);
    await expect(
      c.locator(
        '[data-slot="sidebar-group"][data-navigation-section="workspace"]:visible',
      ),
    ).toBeVisible();
    await c.goto("/projects");
    // Text-free: empty-state hook instead of visible copy.
    await expect(c.locator('[data-testid="projects-empty"]')).toBeVisible();
    await expect(c.locator(`a[href$="/projects/${ids.main}"]`)).toHaveCount(0);
    await p.getByTestId("assign-group-organizer").click();
    await expect(
      p.locator('[role="alert"]:not(#__next-route-announcer__)'),
    ).toBeVisible();
    await expect
      .poll(() =>
        db
          .select()
          .from(coordinatorAssignments)
          .where(
            and(
              eq(coordinatorAssignments.partnershipId, ids.partnership),
              eq(coordinatorAssignments.userId, actors.C.id),
            ),
          ),
      )
      .toHaveLength(1);
    expect(await membershipRole("C", ids.partner)).toEqual([
      { role: ORGANIZATION_ROLES.ProjectCoordinator },
    ]);
    await c.goto("/projects");
    await expect(
      c.locator(`a[href$="/projects/${ids.main}"]`).filter({ visible: true }),
    ).toBeVisible();
    await expect(c.locator(`a[href$="/projects/${ids.other}"]`)).toHaveCount(0);
    await openProjectPartnership(c, ids.main, ids.partnership);
    // Text-free: membership proven by assertJoined DB proof in this flow (no email copy).
    // (Joined-card presence already proven by the section assertion above.)
    await c.getByTestId("participation-tab-organizers").click();
    await expect(c.getByTestId("participation-tab-organizers")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(
      p.getByTestId("participation-tab-organizers").locator('[data-count="1"]'),
    ).toBeVisible();
    await expect(
      c.getByTestId("participation-tab-organizers").locator("[data-count]"),
    ).toHaveCount(0);
    const organizerPanel = c.getByRole("tabpanel", {
      name: participationMessages.participations.surface.tabs.organizers,
    });
    await expect(
      organizerPanel.getByTestId("group-organizer-unavailable"),
    ).toBeVisible();
    await expect(organizerPanel.getByRole("button")).toHaveCount(0);
    await expect(organizerPanel.getByRole("combobox")).toHaveCount(0);
    await expect(
      organizerPanel.getByTestId("assign-group-organizer"),
    ).toHaveCount(0);
    await expect(
      organizerPanel.getByTestId("revoke-group-organizer"),
    ).toHaveCount(0);
    await p.getByTestId("revoke-group-organizer").click();
    await p.getByRole("dialog").getByTestId("confirm-dialog-execute").click();
    await expect(
      p.locator('[role="alert"]:not(#__next-route-announcer__)'),
    ).toBeVisible();
    await expect
      .poll(() =>
        db
          .select()
          .from(coordinatorAssignments)
          .where(
            and(
              eq(coordinatorAssignments.partnershipId, ids.partnership),
              eq(coordinatorAssignments.userId, actors.C.id),
            ),
          ),
      )
      .toHaveLength(0);
    expect(await membershipRole("C", ids.partner)).toEqual([
      { role: ORGANIZATION_ROLES.ProjectCoordinator },
    ]);
    await c.goto("/projects");
    // Text-free: empty-state hook instead of visible copy.
    await expect(c.locator('[data-testid="projects-empty"]')).toBeVisible();
    await expect(c.locator(`a[href$="/projects/${ids.main}"]`)).toHaveCount(0);
    const partnershipPath = `/de${participantsURL}`;
    expect((await c.goto(partnershipPath))?.status()).toBe(403);
    expect(new URL(c.url()).pathname).toBe(partnershipPath);
    await expect(c.getByTestId("sidebar-nav-projects")).toBeVisible();
    await expect(
      c.getByRole("main").getByRole("alert", {
        name: shellMessages.shell.forbidden.title,
      }),
    ).toBeVisible();
    await expect(c.getByTestId("project-participations")).toHaveCount(0);
    await expect(c.getByTestId("participation-add")).toHaveCount(0);
  });
});
