import { createHmac, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";

import { db } from "@greendex/database";
import {
  account,
  groupOrganizerInvitationsTable as invitations,
  member,
  organization,
  partnerCoordinatorAssignmentsTable as assignments,
  projectPartnerOrganizationsTable as partnerships,
  projectsTable as projects,
  user,
} from "@greendex/database/schema";
import { expect, test, type BrowserContext } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import { eq, inArray } from "drizzle-orm";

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
const actors = ["manager", "invitee", "wrong", "unverified", "cancel"].map(
  (name) => ({
    id: randomUUID(),
    name,
    email: `${randomUUID()}@example.invalid`,
    password: randomUUID(),
  }),
);
const [manager, invitee, wrong, unverified, cancelled] = actors;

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
  await db.insert(invitations).values(
    [
      { id: invitationId, email: invitee.email },
      { id: cancellableId, email: cancelled.email },
      { id: unverifiedInvitation, email: unverified.email },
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
    const managerPage = await managerContext.newPage();
    await managerPage.goto(
      `${cost}/en-GB/app/projects/${projectId}?panel=people`,
    );
    await managerPage.getByTestId("manage-tab").click();
    await managerPage.getByTestId("manage-organizers").click();
    const accepted = managerPage.locator(
      '[data-testid="group-organizer-invitation"][data-status="accepted"]',
    );
    await expect(accepted).toHaveCount(1);
    const pending = managerPage.locator(
      `[data-invitation-id="${cancellableId}"]`,
    );
    await expect(pending).toHaveAttribute("data-status", "pending");
    await pending.getByTestId("cancel-group-organizer-invitation").click();
    await expect(pending).toHaveAttribute("data-status", "cancelled");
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
    await managerPage.route(
      "**/api/rpc/groupOrganizerInvitations/{issue,resend}",
      async (route) => {
        deliveryCalls.push(
          new URL(route.request().url()).pathname.split("/").at(-1) ?? "",
        );
        await route.fulfill({ json: { json: { delivery: "sent" } } });
      },
    );
    await managerPage
      .locator(`[data-invitation-id="${unverifiedInvitation}"]`)
      .getByTestId("resend-group-organizer-invitation")
      .click();
    await managerPage
      .getByTestId("group-organizer-invite-email")
      .fill("new@example.invalid");
    await managerPage.getByTestId("issue-group-organizer-invitation").click();
    await expect.poll(() => deliveryCalls).toEqual(["resend", "issue"]);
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
      managerPage.locator(
        '[data-testid="group-organizer-invitation"][data-status="accepted"]',
      ),
    ).toHaveCount(1);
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
    await wrongContext.close();
  }
});
