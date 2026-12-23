import { createHmac, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";

import { activateCoordinatorAssignment, db } from "@greendex/database";
import {
  account,
  groupOrganizerInvitationsTable as invitations,
  hostProjectAssignmentsTable as hostedAssignments,
  member,
  organization,
  partnerCoordinatorAssignmentsTable as assignments,
  projectPartnerOrganizationsTable as partnerships,
  projectParticipantsTable as participations,
  projectsTable as projects,
  user,
} from "@greendex/database/schema";
import { expect, test, type BrowserContext } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import { and, eq, inArray, sql } from "drizzle-orm";

// Mail safety: seed the invitation and accounts; intercept only the two UI commands
// that would deliver mail. Real delivery and lifecycle are tested at the procedure seam.
const costTrackerEnv = parseEnv(
  readFileSync(new URL("../../../../cost-tracker/.env", import.meta.url), "utf8"),
);
const host = randomUUID();
const partner = randomUUID();
const projectId = randomUUID();
const otherProjectId = randomUUID();
const partnerHostedProject = randomUUID();
const partnershipId = randomUUID();
const otherPartnershipId = randomUUID();
const invitationId = randomUUID();
const cancellableId = randomUUID();
const preservingInvitationId = randomUUID();
const participationId = randomUUID();
const independentMembershipId = randomUUID();
const actors = [
  "manager",
  "invitee",
  "wrong",
  "unverified",
  "cancel",
  "preserving-recipient",
  "assignment-retention-recipient",
].map((name) => ({
  id: randomUUID(),
  name,
  email: `${randomUUID()}@example.invalid`,
  password: randomUUID(),
}));
const [
  manager,
  invitee,
  wrong,
  unverified,
  cancelled,
  preservingRecipient,
  retentionRecipient,
] = actors;

function loopback(value?: string) {
  if (!value) throw new Error("Both local application URLs must be configured");
  const url = new URL(value);
  if (!["localhost", "127.0.0.1"].includes(url.hostname))
    throw new Error("This proof runs on loopback only");
  return url.origin;
}

async function signIn(
  context: BrowserContext,
  origin: string,
  actor: (typeof actors)[number],
) {
  const response = await context.request.post(
    `${origin}/api/auth/sign-in/email`,
    {
      headers: { origin },
      data: { email: actor.email, password: actor.password },
    },
  );
  expect(response.status()).toBe(200);
  expect(
    (await context.cookies(origin)).some(({ name }) =>
      name.includes("session_token"),
    ),
  ).toBe(true);
}
async function active(
  context: BrowserContext,
  origin: string,
  organizationId: string,
) {
  return (
    await context.request.post(`${origin}/api/auth/organization/set-active`, {
      headers: { origin },
      data: { organizationId },
    })
  ).status();
}
async function rpc(
  context: BrowserContext,
  origin: string,
  path: string,
  json?: unknown,
  meta?: ["date", string][],
) {
  return (
    await context.request.post(`${origin}/api/rpc/${path}`, {
      headers: { origin },
      data: { json, meta },
    })
  ).status();
}

let secret: string;
let unverifiedSecret: string;
let cancelledSecret: string;
let preservingSecret: string;
const unverifiedInvitation = randomUUID();

test.beforeAll(async () => {
  const signingKey = costTrackerEnv.BETTER_AUTH_SECRET;
  if (!signingKey)
    throw new Error("Cost Tracker test signing configuration is missing");
  const link = (id: string) =>
    createHmac("sha256", signingKey)
      .update(`greendex:group-organizer-invitation:v1:${id}`)
      .digest("base64url");
  secret = link(invitationId);
  unverifiedSecret = link(unverifiedInvitation);
  cancelledSecret = link(cancellableId);
  preservingSecret = link(preservingInvitationId);
  await db.insert(organization).values(
    [host, partner].map((id) => ({
      id,
      slug: id,
      name: `Organizer fixture ${id}`,
      country: "DE" as const,
      createdAt: new Date(),
    })),
  );
  await db.insert(projects).values(
    [projectId, otherProjectId, partnerHostedProject].map((id) => ({
      id,
      organizationId: id === partnerHostedProject ? partner : host,
      name: "Organizer fixture Project",
      country: "DE" as const,
      location: "Berlin",
      startDate: new Date(),
      endDate: new Date(),
    })),
  );
  await db.insert(partnerships).values([
    { id: partnershipId, projectId, organizationId: partner },
    {
      id: otherPartnershipId,
      projectId: otherProjectId,
      organizationId: partner,
    },
  ]);
  for (const actor of actors) {
    await db.insert(user).values({
      id: actor.id,
      email: actor.email,
      name: actor.name,
      emailVerified: true,
    });
    await db.insert(account).values({
      id: randomUUID(),
      userId: actor.id,
      accountId: actor.id,
      providerId: "credential",
      password: await hashPassword(actor.password),
    });
  }
  await db.insert(member).values({
    id: randomUUID(),
    userId: manager.id,
    organizationId: partner,
    role: "owner",
    createdAt: new Date(),
  });
  await db.insert(member).values({
    id: independentMembershipId,
    userId: preservingRecipient.id,
    organizationId: host,
    role: "participant",
    createdAt: new Date(),
  });
  await db.insert(participations).values({
    id: participationId,
    projectId,
    userId: preservingRecipient.id,
    representedOrganizationId: partner,
    displayName: "Existing Participation",
    country: "DE",
  });
  await db.insert(invitations).values(
    [
      { id: invitationId, email: invitee.email },
      { id: cancellableId, email: cancelled.email },
      { id: unverifiedInvitation, email: unverified.email },
      { id: preservingInvitationId, email: preservingRecipient.email },
    ].map((invitation) => ({
      ...invitation,
      partnershipId,
      organizationId: partner,
      projectId,
      issuedByUserId: manager.id,
      expiresAt: new Date(Date.now() + 604_800_000),
    })),
  );
});

test.afterAll(async () => {
  await db
    .delete(projects)
    .where(
      inArray(projects.id, [projectId, otherProjectId, partnerHostedProject]),
    );
  await db.delete(organization).where(inArray(organization.id, [host, partner]));
  await db.delete(user).where(
    inArray(
      user.id,
      actors.map(({ id }) => id),
    ),
  );
});

test("a verified Group Organizer Invitation grants one Partner assignment across both applications", async ({
  browser,
  baseURL,
}) => {
  const cost = loopback(
    process.env.COST_TRACKER_E2E_BASE_URL ?? costTrackerEnv.NEXT_PUBLIC_BASE_URL,
  );
  const calculator = loopback(baseURL);
  const ctContext = await browser.newContext();
  const calculatorContext = await browser.newContext();
  const managerContext = await browser.newContext();
  const calculatorManagerContext = await browser.newContext();
  const wrongContext = await browser.newContext();
  try {
    const page = await ctContext.newPage();
    const wrongPage = await wrongContext.newPage();
    await signIn(wrongContext, cost, wrong);
    async function openInvitation(
      target: typeof page,
      id = invitationId,
      signature = secret,
    ) {
      // Pass the fragment via client script, not Playwright's navigation diagnostics.
      await target.goto(`${cost}/en-GB/group-organizer-invitations/${id}`);
      await expect(
        target.getByTestId("group-organizer-invitation-missing-link"),
      ).toBeVisible();
      await target.evaluate((value) => {
        window.location.hash = value;
      }, signature);
    }
    await openInvitation(wrongPage);
    await wrongPage.getByTestId("accept-group-organizer-invitation").click();
    await expect(
      wrongPage.getByTestId("group-organizer-invitation-error"),
    ).toHaveAttribute("data-reason", "GROUP_ORGANIZER_INVITATION_WRONG_ACCOUNT");
    expect(
      await db
        .select()
        .from(assignments)
        .where(eq(assignments.partnershipId, partnershipId)),
    ).toHaveLength(0);

    const unverifiedContext = await browser.newContext();
    try {
      await signIn(unverifiedContext, cost, unverified);
      await db
        .update(user)
        .set({ emailVerified: false })
        .where(eq(user.id, unverified.id));
      const unverifiedPage = await unverifiedContext.newPage();
      await openInvitation(
        unverifiedPage,
        unverifiedInvitation,
        unverifiedSecret,
      );
      await expect(
        unverifiedPage.getByTestId("auth-verification-message"),
      ).toBeVisible();
      await expect(
        unverifiedPage.getByTestId("accept-group-organizer-invitation"),
      ).toHaveCount(0);
    } finally {
      await unverifiedContext.close();
    }

    await openInvitation(page);
    await page.getByTestId("group-organizer-sign-in").click();
    await page
      .locator('[data-testid="auth-account-navigation"][href*="/register?"]')
      .click();
    await expect
      .poll(() => new URL(page.url()).pathname.endsWith("/register"))
      .toBe(true);
    await page
      .locator('[data-testid="auth-account-navigation"][href*="/login?"]')
      .click();
    await expect
      .poll(() => new URL(page.url()).pathname.endsWith("/login"))
      .toBe(true);
    const login = page.locator(
      'form:has(input[name="email"]):not(:has(input[name="name"]))',
    );
    await login.locator('input[name="email"]').fill(invitee.email);
    await login.locator('input[name="password"]').fill(invitee.password);
    await login.locator('button[type="submit"]').click();
    await expect(
      page.getByTestId("accept-group-organizer-invitation"),
    ).toBeEnabled();
    expect(
      await db
        .select()
        .from(assignments)
        .where(eq(assignments.partnershipId, partnershipId)),
    ).toHaveLength(0);
    expect(
      (
        await ctContext.request.get(
          `${cost}/api/rpc/groupOrganizerInvitations/accept`,
        )
      ).status(),
    ).toBe(405);
    await page.getByTestId("accept-group-organizer-invitation").click();
    await expect(
      page.getByTestId("group-organizer-invitation-accepted"),
    ).toBeVisible();
    await page
      .locator("section")
      .filter({ has: page.getByTestId("group-organizer-invitation-accepted") })
      .getByRole("button")
      .click();
    await expect
      .poll(() =>
        new URL(page.url()).pathname.endsWith(
          `/partnerships/${partnershipId}/participations`,
        ),
      )
      .toBe(true);
    expect(
      await rpc(ctContext, cost, "projectPartnerships/getScope", {
        partnershipId,
      }),
    ).toBe(200);
    expect(
      await rpc(ctContext, cost, "projectPartnerships/getScope", {
        partnershipId: otherPartnershipId,
      }),
    ).toBe(403);
    expect(
      await rpc(
        ctContext,
        cost,
        "projects/create",
        {
          name: "Forbidden",
          country: "DE" as const,
          location: "Berlin",
          startDate: "2027-01-01T00:00:00.000Z",
          endDate: "2027-01-02T00:00:00.000Z",
        },
        [
          ["date", "startDate"],
          ["date", "endDate"],
        ],
      ),
    ).toBe(403);
    expect(
      await rpc(ctContext, cost, "organizations/updateSettings", {
        organizationId: partner,
        name: "Forbidden",
        country: "DE",
      }),
    ).toBe(403);
    expect(await rpc(ctContext, cost, "projects/archive", { projectId })).toBe(
      403,
    );
    expect(await active(ctContext, cost, host)).toBeGreaterThanOrEqual(400);

    await signIn(calculatorContext, calculator, invitee);
    expect(await active(calculatorContext, calculator, partner)).toBe(200);
    expect(
      await rpc(calculatorContext, calculator, "projects/getById", {
        id: projectId,
      }),
    ).toBe(403);
    expect(
      await rpc(calculatorContext, calculator, "projects/getById", {
        id: partnerHostedProject,
      }),
    ).toBe(403);
    expect(
      await rpc(
        calculatorContext,
        calculator,
        "projects/create",
        {
          organizationId: partner,
          name: "Forbidden",
          country: "DE" as const,
          location: "Berlin",
          startDate: "2027-01-01T00:00:00.000Z",
          endDate: "2027-01-02T00:00:00.000Z",
        },
        [
          ["date", "startDate"],
          ["date", "endDate"],
        ],
      ),
    ).toBe(403);
    const organizationUpdate = await calculatorContext.request.post(
      `${calculator}/api/auth/organization/update`,
      {
        headers: { origin: calculator },
        data: { organizationId: partner, data: { name: "Forbidden" } },
      },
    );
    expect(organizationUpdate.status()).toBe(403);
    expect(
      await active(calculatorContext, calculator, host),
    ).toBeGreaterThanOrEqual(400);

    await signIn(managerContext, cost, manager);
    expect(await active(managerContext, cost, partner)).toBe(200);
    await signIn(calculatorManagerContext, calculator, manager);
    expect(await active(calculatorManagerContext, calculator, partner)).toBe(200);
    for (const [origin, recipient, managerSession] of [
      [cost, ctContext, managerContext],
      [calculator, calculatorContext, calculatorManagerContext],
    ] as const) {
      expect(await active(recipient, origin, partner)).toBe(200);
      for (const [context, expectedStatus, expectedIds] of [
        [recipient, 403, [invitee.id]],
        [managerSession, 200, [invitee.id, manager.id]],
      ] as const) {
        const read = (path: string) =>
          context.request.get(`${origin}/api/auth/organization/${path}`, {
            headers: { origin },
          });
        const directory = await read("list-members");
        expect(directory.status()).toBe(expectedStatus);
        if (expectedStatus === 200)
          expect((await directory.json()).total).toBe(2);
        const full = await read("get-full-organization");
        expect(full.status()).toBe(200);
        const details = await full.json();
        expect(details.id).toBe(partner);
        expect(
          details.members.map((entry: { userId: string }) => entry.userId).sort(),
        ).toEqual([...expectedIds].sort());
        expect((await read("get-active-member-role")).status()).toBe(200);
      }
    }
    const managerPage = await managerContext.newPage();
    await managerPage.goto(`${cost}/de/app/projects/${projectId}?panel=people`);
    await managerPage.getByTestId("manage-tab").click();
    await managerPage.getByTestId("manage-organizers").click();
    const accepted = managerPage.locator(
      `[data-invitation-id="${invitationId}"]`,
    );
    await expect(accepted).toHaveAttribute("data-status", "accepted");
    await expect(
      accepted.getByTestId("resend-group-organizer-invitation"),
    ).toHaveCount(0);
    await expect(
      accepted.getByTestId("cancel-group-organizer-invitation"),
    ).toHaveCount(0);
    const pending = managerPage.locator(
      `[data-invitation-id="${cancellableId}"]`,
    );
    await expect(pending).toHaveAttribute("data-status", "pending");
    await pending.getByTestId("cancel-group-organizer-invitation").click();
    await expect(pending).toHaveAttribute("data-status", "cancelled");
    await expect(
      pending.getByTestId("resend-group-organizer-invitation"),
    ).toHaveCount(0);
    await expect(
      pending.getByTestId("cancel-group-organizer-invitation"),
    ).toHaveCount(0);
    const closedContext = await browser.newContext();
    try {
      await signIn(closedContext, cost, cancelled);
      const closedPage = await closedContext.newPage();
      await openInvitation(closedPage, cancellableId, cancelledSecret);
      await closedPage.getByTestId("accept-group-organizer-invitation").click();
      await expect(
        closedPage.getByTestId("group-organizer-invitation-error"),
      ).toHaveAttribute("data-reason", "GROUP_ORGANIZER_INVITATION_CLOSED");
    } finally {
      await closedContext.close();
    }
    const deliveryCalls: string[] = [];
    const deliveryLocales: unknown[] = [];
    await managerPage.route(
      "**/api/rpc/groupOrganizerInvitations/{issue,resend}",
      async (route) => {
        deliveryCalls.push(
          new URL(route.request().url()).pathname.split("/").at(-1) ?? "",
        );
        deliveryLocales.push(route.request().postDataJSON().json.locale);
        const delivery = deliveryCalls.at(-1) === "resend" ? "sent" : "failed";
        await route.fulfill({ json: { json: { delivery } } });
      },
    );
    await managerPage
      .locator(`[data-invitation-id="${unverifiedInvitation}"]`)
      .getByTestId("resend-group-organizer-invitation")
      .click();
    await expect(
      managerPage
        .locator(
          '[data-testid="spa-notification"][data-notification-type="success"]',
        )
        .last(),
    ).toBeVisible();
    await managerPage
      .getByTestId("group-organizer-invite-email")
      .fill("new@example.invalid");
    await managerPage.getByTestId("issue-group-organizer-invitation").click();
    await expect.poll(() => deliveryCalls).toEqual(["resend", "issue"]);
    expect(deliveryLocales).toEqual(["de", "de"]);
    await expect(
      managerPage
        .locator(
          '[data-testid="spa-notification"][data-notification-type="error"]',
        )
        .last(),
    ).toBeVisible();
    expect(
      await rpc(
        managerContext,
        cost,
        "projectPartnerships/removePartnerCoordinator",
        { partnershipId, userId: invitee.id },
      ),
    ).toBe(200);
    await managerPage.goto(
      `${cost}/en-GB/partnerships/${partnershipId}/participations`,
    );
    await managerPage.getByTestId("participation-tab-organizers").click();
    await expect(
      managerPage.getByTestId("issue-group-organizer-invitation"),
    ).toBeEnabled();
    await expect(
      managerPage.locator(`[data-invitation-id="${invitationId}"]`),
    ).toHaveAttribute("data-status", "accepted");
    await managerPage
      .locator(`[data-invitation-id="${unverifiedInvitation}"]`)
      .getByTestId("resend-group-organizer-invitation")
      .click();
    await expect(
      managerPage.locator('[data-slot="toast"][data-type="success"]'),
    ).toBeVisible();
    await managerPage
      .getByTestId("group-organizer-invite-email")
      .fill("new@example.invalid");
    await managerPage.getByTestId("issue-group-organizer-invitation").click();
    await expect(
      managerPage.locator('[data-slot="toast"][data-type="error"]'),
    ).toBeVisible();
    expect(deliveryCalls).toEqual(["resend", "issue", "resend", "issue"]);
    expect(deliveryLocales).toEqual(["de", "de", "en-GB", "en-GB"]);
    expect(await active(ctContext, cost, partner)).toBe(200);
    expect(
      await rpc(ctContext, cost, "projectPartnerships/getScope", {
        partnershipId,
      }),
    ).toBe(403);
  } finally {
    await ctContext.close();
    await calculatorContext.close();
    await managerContext.close();
    await calculatorManagerContext.close();
    await wrongContext.close();
  }
});

test("acceptance and revocation leave an authenticated recipient's independent role and Project Participation untouched", async ({
  browser,
  baseURL,
}) => {
  const cost = loopback(
    process.env.COST_TRACKER_E2E_BASE_URL ?? costTrackerEnv.NEXT_PUBLIC_BASE_URL,
  );
  const calculator = loopback(baseURL);
  const recipientContext = await browser.newContext();
  const managerContext = await browser.newContext();
  const calculatorContext = await browser.newContext();
  async function independentRecords() {
    // xmin changes even on a no-op UPDATE; identical labels or values are not proof.
    return {
      membership: await db
        .select({
          id: member.id,
          role: member.role,
          version: sql<string>`xmin::text`,
        })
        .from(member)
        .where(eq(member.id, independentMembershipId)),
      participations: await db
        .select({ id: participations.id, version: sql<string>`xmin::text` })
        .from(participations)
        .where(eq(participations.userId, preservingRecipient.id)),
    };
  }
  try {
    await signIn(recipientContext, cost, preservingRecipient);
    await signIn(calculatorContext, calculator, preservingRecipient);
    expect(await active(recipientContext, cost, host)).toBe(200);
    expect(await active(calculatorContext, calculator, host)).toBe(200);
    const before = await independentRecords();
    expect(before.membership).toEqual([
      {
        id: independentMembershipId,
        role: "participant",
        version: expect.any(String),
      },
    ]);
    expect(before.participations).toEqual([
      { id: participationId, version: expect.any(String) },
    ]);
    expect(await active(recipientContext, cost, partner)).toBeGreaterThanOrEqual(
      400,
    );
    const page = await recipientContext.newPage();
    await page.goto(
      `${cost}/en-GB/group-organizer-invitations/${preservingInvitationId}`,
    );
    await expect(
      page.getByTestId("group-organizer-invitation-missing-link"),
    ).toBeVisible();
    await page.evaluate((value) => {
      window.location.hash = value;
    }, preservingSecret);
    await page.getByTestId("accept-group-organizer-invitation").click();
    await expect(
      page.getByTestId("group-organizer-invitation-accepted"),
    ).toBeVisible();
    expect(await active(recipientContext, cost, partner)).toBe(200);
    expect(
      await rpc(recipientContext, cost, "projectPartnerships/getScope", {
        partnershipId,
      }),
    ).toBe(200);
    expect(await independentRecords()).toEqual(before);

    await signIn(managerContext, cost, manager);
    expect(await active(managerContext, cost, partner)).toBe(200);
    expect(
      await rpc(
        managerContext,
        cost,
        "projectPartnerships/removePartnerCoordinator",
        { partnershipId, userId: preservingRecipient.id },
      ),
    ).toBe(200);
    expect(
      await rpc(recipientContext, cost, "projectPartnerships/getScope", {
        partnershipId,
      }),
    ).toBe(403);
    expect(await active(recipientContext, cost, host)).toBe(200);
    expect(await active(calculatorContext, calculator, host)).toBe(200);
    expect(await independentRecords()).toEqual(before);
  } finally {
    await recipientContext.close();
    await managerContext.close();
    await calculatorContext.close();
  }
});

test("invitation promotion activates only the named retained assignment", async ({
  browser,
  baseURL,
}) => {
  const cost = loopback(
    process.env.COST_TRACKER_E2E_BASE_URL ?? costTrackerEnv.NEXT_PUBLIC_BASE_URL,
  );
  const calculator = loopback(baseURL);
  const recipientContext = await browser.newContext();
  const calculatorContext = await browser.newContext();
  const managerContext = await browser.newContext();
  const userId = retentionRecipient.id;
  const membershipId = randomUUID();
  const invitation = randomUUID();
  const signingKey = costTrackerEnv.BETTER_AUTH_SECRET;
  if (!signingKey)
    throw new Error("Cost Tracker test signing configuration is missing");
  const acceptance = {
    invitationId: invitation,
    secret: createHmac("sha256", signingKey)
      .update(`greendex:group-organizer-invitation:v1:${invitation}`)
      .digest("base64url"),
  };
  async function partnerScopes() {
    return db
      .select({ partnershipId: assignments.partnershipId })
      .from(assignments)
      .where(eq(assignments.userId, userId));
  }
  try {
    await db.insert(member).values([
      {
        id: membershipId,
        organizationId: partner,
        userId,
        role: "coordinator",
        createdAt: new Date(),
      },
      {
        id: randomUUID(),
        organizationId: host,
        userId,
        role: "coordinator",
        createdAt: new Date(),
      },
    ]);
    await db.insert(hostedAssignments).values([
      { projectId: partnerHostedProject, userId },
      { projectId, userId },
    ]);
    await db.insert(assignments).values([
      { partnershipId, userId },
      { partnershipId: otherPartnershipId, userId },
    ]);
    await db
      .update(member)
      .set({ role: "participant" })
      .where(eq(member.id, membershipId));
    await db.insert(invitations).values({
      id: invitation,
      partnershipId,
      organizationId: partner,
      projectId,
      email: retentionRecipient.email,
      issuedByUserId: manager.id,
      expiresAt: new Date(Date.now() + 604_800_000),
    });
    await signIn(recipientContext, cost, retentionRecipient);
    await signIn(calculatorContext, calculator, retentionRecipient);
    await signIn(managerContext, cost, manager);
    expect(await active(recipientContext, cost, partner)).toBe(200);
    expect(await active(calculatorContext, calculator, partner)).toBe(200);
    expect(await active(managerContext, cost, partner)).toBe(200);
    expect(
      await rpc(
        recipientContext,
        cost,
        "groupOrganizerInvitations/accept",
        acceptance,
      ),
    ).toBe(200);
    expect(
      await rpc(recipientContext, cost, "projectPartnerships/getScope", {
        partnershipId,
      }),
    ).toBe(200);
    expect(
      await rpc(recipientContext, cost, "projectPartnerships/getScope", {
        partnershipId: otherPartnershipId,
      }),
    ).toBe(403);
    expect(
      await rpc(recipientContext, cost, "projects/get", {
        projectId: partnerHostedProject,
      }),
    ).toBe(403);
    expect(
      await rpc(recipientContext, cost, "projects/archive", {
        projectId: partnerHostedProject,
      }),
    ).toBe(403);
    expect(
      await rpc(calculatorContext, calculator, "projects/getById", {
        id: partnerHostedProject,
      }),
    ).toBe(403);
    expect(await partnerScopes()).toEqual(
      expect.arrayContaining([
        { partnershipId },
        { partnershipId: otherPartnershipId },
      ]),
    );
    expect(
      await db
        .select({ id: hostedAssignments.projectId })
        .from(hostedAssignments)
        .where(
          and(
            eq(hostedAssignments.projectId, partnerHostedProject),
            eq(hostedAssignments.userId, userId),
          ),
        ),
    ).toEqual([{ id: partnerHostedProject }]);

    expect(await active(recipientContext, cost, host)).toBe(200);
    expect(await active(calculatorContext, calculator, host)).toBe(200);
    expect(await rpc(recipientContext, cost, "projects/get", { projectId })).toBe(
      200,
    );
    expect(
      await rpc(calculatorContext, calculator, "projects/getById", {
        id: projectId,
      }),
    ).toBe(200);
    expect(await active(recipientContext, cost, partner)).toBe(200);
    expect(
      await rpc(
        managerContext,
        cost,
        "projectPartnerships/assignPartnerCoordinator",
        { partnershipId: otherPartnershipId, userId },
      ),
    ).toBe(200);
    expect(
      await rpc(recipientContext, cost, "projectPartnerships/getScope", {
        partnershipId: otherPartnershipId,
      }),
    ).toBe(200);
    expect(
      await rpc(recipientContext, cost, "projects/get", {
        projectId: partnerHostedProject,
      }),
    ).toBe(403);

    expect(
      await rpc(
        managerContext,
        cost,
        "projectPartnerships/removePartnerCoordinator",
        { partnershipId, userId },
      ),
    ).toBe(200);
    expect(
      await rpc(
        recipientContext,
        cost,
        "groupOrganizerInvitations/accept",
        acceptance,
      ),
    ).toBe(200);
    expect(
      await rpc(recipientContext, cost, "projectPartnerships/getScope", {
        partnershipId,
      }),
    ).toBe(403);
    expect(
      await rpc(recipientContext, cost, "projectPartnerships/getScope", {
        partnershipId: otherPartnershipId,
      }),
    ).toBe(200);

    await activateCoordinatorAssignment(db, {
      projectId: partnerHostedProject,
      userId,
    });
    const hosted = await recipientContext.request.post(
      `${cost}/api/rpc/projects/get`,
      {
        headers: { origin: cost },
        data: { json: { projectId: partnerHostedProject } },
      },
    );
    expect(hosted.status()).toBe(200);
    expect((await hosted.json()).json.canArchive).toBe(true);
    expect(await active(calculatorContext, calculator, partner)).toBe(200);
    expect(
      await rpc(calculatorContext, calculator, "projects/getById", {
        id: partnerHostedProject,
      }),
    ).toBe(200);
  } finally {
    await recipientContext.close();
    await calculatorContext.close();
    await managerContext.close();
  }
});
