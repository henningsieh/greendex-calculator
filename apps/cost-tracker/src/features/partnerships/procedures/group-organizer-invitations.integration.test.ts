import { randomUUID } from "node:crypto";

import {
  costTrackerOrganizationRoles,
  parseOrganizationRoles,
} from "@greendex/auth";
import { db } from "@greendex/database";
import {
  claimsTable,
  groupOrganizerInvitationsTable as storedInvitations,
  partnerOrganizationSetupLinksTable as setupLinks,
  member,
  organization,
  partnerCoordinatorAssignmentsTable as assignments,
  projectPartnerOrganizationsTable as partnerships,
  projectParticipantsTable as participations,
  projectsTable as projects,
  user,
} from "@greendex/database/schema";
import { createRouterClient } from "@orpc/server";
import { and, eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const delivery = vi.hoisted(() => ({
  sendGroupOrganizerInvitation: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/lib/email", () => ({ ...delivery, emailSender: {} }));
const authApi = vi.hoisted(() => ({
  getSession: vi.fn(),
  hasPermission: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ auth: { api: authApi } }));

import { router } from "@/lib/orpc/router";

const host = randomUUID();
const partner = randomUUID();
const other = randomUUID();
const manager = randomUUID();
const hostManager = randomUUID();
const replacement = randomUUID();
const actorIds = [manager, hostManager, replacement];
const projectId = randomUUID();
const otherProjectId = randomUUID();
const partnershipId = randomUUID();
const sameProjectOtherPartnerId = randomUUID();
const otherPartnershipId = randomUUID();
const sessions = new Map<string, { actor: string; org: string | null }>();
const email = (id: string) => `${id}@example.invalid`;

async function createUser(id: string, emailVerified = true) {
  await db.insert(user).values({
    id,
    name: "Organizer invitation test",
    email: email(id),
    emailVerified,
  });
}
async function grant(userId: string, organizationId: string, role: string) {
  await db.insert(member).values({
    id: randomUUID(),
    userId,
    organizationId,
    role,
    createdAt: new Date(),
  });
}
async function membershipRole(userId: string, organizationId: string = partner) {
  const [row] = await db
    .select({ role: member.role })
    .from(member)
    .where(
      and(eq(member.userId, userId), eq(member.organizationId, organizationId)),
    );
  return row?.role;
}
function client(actor: string, org: string | null = partner) {
  const key = randomUUID();
  sessions.set(key, { actor, org });
  return createRouterClient(router, {
    context: () => ({ headers: new Headers({ "x-test-session": key }) }),
  });
}

beforeAll(async () => {
  await db.insert(organization).values(
    [host, partner, other].map((id) => ({
      id,
      slug: id,
      name: "Organizer invitation test",
      country: "DE" as const,
      createdAt: new Date(),
    })),
  );
  await db.insert(projects).values(
    [projectId, otherProjectId].map((id) => ({
      id,
      organizationId: host,
      name: "Organizer invitation test",
      country: "DE" as const,
      location: "Berlin",
      startDate: new Date(),
      endDate: new Date(),
    })),
  );
  await db.insert(partnerships).values([
    { id: partnershipId, projectId, organizationId: partner },
    { id: sameProjectOtherPartnerId, projectId, organizationId: other },
    {
      id: otherPartnershipId,
      projectId: otherProjectId,
      organizationId: partner,
    },
  ]);
  for (const id of actorIds) await createUser(id);
  await grant(manager, partner, "owner");
  await grant(replacement, partner, "admin");
  await grant(hostManager, host, "owner");
  authApi.getSession.mockImplementation(
    async ({ headers }: { headers: Headers }) => {
      const entry = sessions.get(headers.get("x-test-session") ?? "");
      if (!entry) return null;
      const identity = await db.query.user.findFirst({
        where: eq(user.id, entry.actor),
      });
      return { session: { activeOrganizationId: entry.org }, user: identity };
    },
  );
  authApi.hasPermission.mockImplementation(
    async ({
      headers,
      body,
    }: {
      headers: Headers;
      body: { permissions: Record<string, string[]> };
    }) => {
      const entry = sessions.get(headers.get("x-test-session") ?? "");
      const role = entry?.org
        ? await membershipRole(entry.actor, entry.org)
        : undefined;
      return {
        success: parseOrganizationRoles(role ?? "").some(
          (name) =>
            costTrackerOrganizationRoles[name].authorize(body.permissions)
              .success,
        ),
      };
    },
  );
});

afterAll(async () => {
  await db
    .delete(projects)
    .where(inArray(projects.id, [projectId, otherProjectId]));
  await db
    .delete(organization)
    .where(inArray(organization.id, [host, partner, other]));
  await db.delete(user).where(inArray(user.id, actorIds));
});

async function recipient(roles?: string, verified = true) {
  const id = randomUUID();
  actorIds.push(id);
  await createUser(id, verified);
  if (roles) await grant(id, partner, roles);
  return id;
}

function invitations(actor = manager, org: string | null = partner) {
  return client(actor, org).groupOrganizerInvitations;
}

async function issue(actor: string, target = partnershipId) {
  const result = await invitations().issue({
    locale: "de",
    partnershipId: target,
    email: ` ${email(actor).toUpperCase()} `,
  });
  const last = delivery.sendGroupOrganizerInvitation.mock.lastCall?.[0];
  // Sensitive fields are used only as inputs, not included in assertion diagnostics.
  expect(last?.email === email(actor)).toBe(true);
  expect(last?.locale).toBe("de");
  expect(
    last?.invitationId === result.id && typeof last?.secret === "string",
  ).toBe(true);
  return {
    result,
    link: { invitationId: result.id, secret: String(last?.secret) },
  };
}

const day = 86_400_000;

it.each([
  [undefined, "coordinator"],
  ["participant", "participant,coordinator"],
  ["owner", "owner"],
  ["admin,participant", "admin,participant"],
  ["coordinator", "coordinator"],
])(
  "accepts scoped authority while preserving the roles of %s",
  async (before, after) => {
    const actor = await recipient(before);
    await grant(actor, host, "participant");
    await grant(actor, other, "owner");
    await db.insert(participations).values({
      projectId,
      userId: actor,
      representedOrganizationId: partner,
      displayName: "Existing Participation",
      country: "DE",
    });
    const independentMemberships = () =>
      db
        .select({
          id: member.id,
          role: member.role,
          version: sql<string>`xmin::text`,
        })
        .from(member)
        .where(
          and(
            eq(member.userId, actor),
            inArray(member.organizationId, [host, other]),
          ),
        )
        .orderBy(member.id);
    const projectParticipations = () =>
      db
        .select({ id: participations.id, version: sql<string>`xmin::text` })
        .from(participations)
        .where(eq(participations.userId, actor));
    const existingMemberships = await independentMemberships();
    const existingParticipations = await projectParticipations();
    expect(existingMemberships).toHaveLength(2);
    expect(existingParticipations).toHaveLength(1);
    const { link, result } = await issue(actor);
    expect(
      await db.select().from(assignments).where(eq(assignments.userId, actor)),
    ).toHaveLength(0);
    expect(result.status).toBe("pending");
    expect(+result.expiresAt - +result.issuedAt).toBe(7 * day);
    expect(await invitations(actor, null).accept(link)).toEqual({
      accepted: true,
      organizationId: partner,
      partnershipId,
    });
    expect(
      await db
        .select({ partnershipId: assignments.partnershipId })
        .from(assignments)
        .where(eq(assignments.userId, actor)),
    ).toEqual([{ partnershipId }]);
    expect(await membershipRole(actor)).toBe(after);
    expect(await independentMemberships()).toEqual(existingMemberships);
    expect(await projectParticipations()).toEqual(existingParticipations);
    const listed = await invitations().list({ partnershipId });
    expect(listed.find(({ id }) => id === result.id)).toMatchObject({
      status: "accepted",
    });
    expect(listed.some((invitation) => "secret" in invitation)).toBe(false);
    await client(manager).projectPartnerships.removePartnerCoordinator({
      partnershipId,
      userId: actor,
    });
    expect(await independentMemberships()).toEqual(existingMemberships);
    expect(await projectParticipations()).toEqual(existingParticipations);
  },
);

it("keeps independent assignments active for an already eligible recipient", async () => {
  const actor = await recipient("coordinator");
  const organizer = { partnershipId: otherPartnershipId, userId: actor };
  const assign = client(manager).projectPartnerships.assignPartnerCoordinator;
  try {
    await assign(organizer);
    async function assignmentVersion() {
      const [row] = await db
        .select({ version: sql<string>`xmin::text` })
        .from(assignments)
        .where(
          and(
            eq(assignments.partnershipId, organizer.partnershipId),
            eq(assignments.userId, actor),
          ),
        );
      return row?.version;
    }
    const original = await assignmentVersion();
    expect(original).toBeDefined();
    const { link } = await issue(actor);
    await invitations(actor).accept(link);
    await expect(
      client(actor).projectPartnerships.getScope({
        partnershipId: otherPartnershipId,
      }),
    ).resolves.toBeDefined();
    await assign(organizer);
    expect(await assignmentVersion()).toBe(original);
  } finally {
    await db.delete(assignments).where(eq(assignments.userId, actor));
  }
});

it("serializes concurrent accept, refuses broader actions and never restores a revoked assignment", async () => {
  const actor = await recipient();
  const { link } = await issue(actor);
  const accept = invitations(actor, null).accept;
  await Promise.all([accept(link), accept(link)]);
  expect(
    await db.select().from(assignments).where(eq(assignments.userId, actor)),
  ).toHaveLength(1);
  const granted = client(actor);
  expect(await granted.projects.get({ projectId })).toMatchObject({
    relationship: "partner",
  });
  await expect(
    granted.projects.get({ projectId: otherProjectId }),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(
    granted.projectPartnerships.getScope({
      partnershipId: sameProjectOtherPartnerId,
    }),
  ).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(
    client(actor, host).projects.get({ projectId }),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(
    granted.organizations.updateMemberRoles({
      organizationId: partner,
      membershipId: randomUUID(),
      expectedRoles: ["coordinator"],
      roles: ["admin"],
    }),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(
    invitations(actor).issue({
      locale: "en-GB",
      partnershipId,
      email: email(actor),
    }),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(granted.projects.archive({ projectId })).rejects.toMatchObject({
    code: "FORBIDDEN",
  });
  await expect(
    granted.projects.reopen({ projectId, reason: "not allowed" }),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(
    granted.projects.create({
      name: "Unauthorized",
      country: "DE" as const,
      location: "Berlin",
      startDate: new Date("2027-01-01"),
      endDate: new Date("2027-01-02"),
    }),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
  await client(manager).projectPartnerships.removePartnerCoordinator({
    partnershipId,
    userId: actor,
  });
  await accept(link);
  expect(
    await db.select().from(assignments).where(eq(assignments.userId, actor)),
  ).toHaveLength(0);
  expect(await membershipRole(actor)).toBe("coordinator");
  await expect(granted.projects.get({ projectId })).rejects.toMatchObject({
    code: "FORBIDDEN",
  });
});

it("does not honor a Partner assignment after its holder loses email verification", async () => {
  const actor = await recipient();
  const { link } = await issue(actor);
  await invitations(actor, null).accept(link);
  const granted = client(actor);
  expect(await granted.projects.get({ projectId })).toMatchObject({
    relationship: "partner",
  });
  await db.update(user).set({ emailVerified: false }).where(eq(user.id, actor));
  await expect(granted.projects.get({ projectId })).rejects.toMatchObject({
    code: "FORBIDDEN",
  });
  await expect(
    granted.projectPartnerships.getScope({ partnershipId }),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
});

it("rejects a wrong account, unverified recipient, invalid link and cancelled invitation without writes", async () => {
  const actor = await recipient(undefined, false);
  const otherActor = await recipient();
  const { link } = await issue(actor);
  await expect(invitations(otherActor, null).accept(link)).rejects.toMatchObject({
    data: { reason: "GROUP_ORGANIZER_INVITATION_WRONG_ACCOUNT" },
  });
  await expect(invitations(actor, null).accept(link)).rejects.toMatchObject({
    data: { reason: "EMAIL_VERIFICATION_REQUIRED" },
  });
  await db.update(user).set({ emailVerified: true }).where(eq(user.id, actor));
  await expect(
    invitations(actor, null).accept({ ...link, secret: "a".repeat(43) }),
  ).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(
    invitations(hostManager, host).cancel({ invitationId: link.invitationId }),
  ).rejects.toMatchObject({ code: "NOT_FOUND" });
  await invitations().cancel({ invitationId: link.invitationId });
  await expect(invitations(actor, null).accept(link)).rejects.toMatchObject({
    data: { reason: "GROUP_ORGANIZER_INVITATION_CLOSED" },
  });
  expect(await membershipRole(actor)).toBeUndefined();
  expect(await membershipRole(otherActor)).toBeUndefined();
});

it("resends only a live invitation with the same link and restarts the seven-day window", async () => {
  const actor = await recipient();
  const { link, result } = await issue(actor);
  await expect(
    invitations().issue({ locale: "en-GB", partnershipId, email: email(actor) }),
  ).rejects.toMatchObject({ code: "CONFLICT" });
  const before = Date.now();
  const resent = await invitations().resend({
    locale: "en-GB",
    invitationId: result.id,
  });
  expect(delivery.sendGroupOrganizerInvitation.mock.lastCall?.[0]?.locale).toBe(
    "en-GB",
  );
  expect(resent.id).toBe(result.id);
  expect(+resent.expiresAt).toBeGreaterThanOrEqual(before + 7 * day);
  expect(+resent.expiresAt).toBeLessThanOrEqual(Date.now() + 7 * day);
  expect(
    delivery.sendGroupOrganizerInvitation.mock.lastCall?.[0]?.secret ===
      link.secret,
  ).toBe(true);
});

it("commits one pending identity on concurrent issue and permits resend after delivery fails", async () => {
  const actor = await recipient();
  delivery.sendGroupOrganizerInvitation.mockRejectedValueOnce(
    new Error("fixture delivery failure"),
  );
  const issued = await Promise.allSettled([
    invitations().issue({ locale: "en-GB", partnershipId, email: email(actor) }),
    invitations().issue({
      locale: "en-GB",
      partnershipId,
      email: email(actor).toUpperCase(),
    }),
  ]);
  const created = issued.filter((result) => result.status === "fulfilled");
  const refused = issued.filter((result) => result.status === "rejected");
  expect(created).toHaveLength(1);
  expect(refused.map(({ reason }) => reason.code)).toEqual(["CONFLICT"]);
  expect(created[0].value).toMatchObject({
    status: "pending",
    delivery: "failed",
  });
  const [record] = await db
    .select({ id: storedInvitations.id })
    .from(storedInvitations)
    .where(
      and(
        eq(storedInvitations.email, email(actor)),
        eq(storedInvitations.status, "pending"),
      ),
    );
  expect(record.id).toBe(created[0].value.id);
  await expect(
    invitations().resend({ locale: "en-GB", invitationId: record.id }),
  ).resolves.toMatchObject({ id: record.id, delivery: "sent" });
});

it("permanently expires the old link and issues a different link after expiry", async () => {
  const actor = await recipient();
  const first = await issue(actor);
  await db
    .update(storedInvitations)
    .set({ expiresAt: new Date(Date.now() - 1) })
    .where(eq(storedInvitations.id, first.result.id));
  await expect(
    invitations().resend({ locale: "en-GB", invitationId: first.result.id }),
  ).rejects.toMatchObject({ code: "CONFLICT" });
  const second = await issue(actor);
  expect(second.result.id === first.result.id).toBe(false);
  expect(second.link.secret === first.link.secret).toBe(false);
  await expect(invitations(actor, null).accept(first.link)).rejects.toMatchObject(
    { code: "CONFLICT" },
  );
  expect(await membershipRole(actor)).toBeUndefined();
  await expect(
    invitations(actor, null).accept(second.link),
  ).resolves.toMatchObject({ accepted: true });
});

it("rechecks the Partner binding and does not attach a grant after a scope change", async () => {
  const actor = await recipient();
  const { link } = await issue(actor, otherPartnershipId);
  await db
    .update(partnerships)
    .set({ organizationId: other })
    .where(eq(partnerships.id, otherPartnershipId));
  try {
    await expect(invitations(actor, null).accept(link)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect(await membershipRole(actor)).toBeUndefined();
    expect(await membershipRole(actor, other)).toBeUndefined();
    expect(
      await db.select().from(assignments).where(eq(assignments.userId, actor)),
    ).toHaveLength(0);
  } finally {
    await db
      .update(partnerships)
      .set({ organizationId: partner })
      .where(eq(partnerships.id, otherPartnershipId));
  }
});

it("honors a pending link after issuer demotion but refuses the demoted issuer's management actions", async () => {
  const actor = await recipient();
  const { link } = await issue(actor);
  await db
    .update(member)
    .set({ role: "participant" })
    .where(and(eq(member.userId, manager), eq(member.organizationId, partner)));
  try {
    await expect(
      invitations().resend({ locale: "en-GB", invitationId: link.invitationId }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      invitations().cancel({ invitationId: link.invitationId }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      invitations().issue({
        locale: "en-GB",
        partnershipId,
        email: email(actor),
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(invitations(actor, null).accept(link)).resolves.toMatchObject({
      accepted: true,
    });
    expect(await membershipRole(actor)).toBe("coordinator");
    const next = await invitations(replacement).issue({
      locale: "en-GB",
      partnershipId,
      email: email(await recipient()),
    });
    await expect(
      invitations(replacement).cancel({ invitationId: next.id }),
    ).resolves.toMatchObject({ status: "cancelled" });
  } finally {
    await db
      .update(member)
      .set({ role: "owner" })
      .where(and(eq(member.userId, manager), eq(member.organizationId, partner)));
  }
});

it("atomically closes every open invitation and the setup link on archive, without reopening links", async () => {
  const first = await recipient();
  const second = await recipient();
  await grant(replacement, other, "admin");
  const { link } = await issue(first);
  const secondInvite = await invitations(replacement, other).issue({
    locale: "en-GB",
    partnershipId: sameProjectOtherPartnerId,
    email: email(second),
  });
  const secondSecret = String(
    delivery.sendGroupOrganizerInvitation.mock.lastCall?.[0]?.secret,
  );
  await db
    .insert(claimsTable)
    .values(
      [partnershipId, sameProjectOtherPartnerId].map((id) => ({
        partnershipId: id,
        status: "rejected" as const,
        reimbursementAmountEur: "0",
      })),
    )
    .onConflictDoUpdate({
      target: claimsTable.partnershipId,
      set: { status: "rejected", reimbursementAmountEur: "0" },
    });
  const [setupLink] = await db
    .insert(setupLinks)
    .values({
      projectId,
      recipientEmail: email(first),
      secretHash: randomUUID(),
      createdByUserId: hostManager,
      expiresAt: new Date(Date.now() + day),
    })
    .returning({ id: setupLinks.id });
  await client(hostManager, host).projects.archive({ projectId });
  const rows = await db
    .select({ status: storedInvitations.status })
    .from(storedInvitations)
    .where(inArray(storedInvitations.id, [link.invitationId, secondInvite.id]));
  expect(rows).toEqual([{ status: "cancelled" }, { status: "cancelled" }]);
  await expect(
    db.query.partnerOrganizationSetupLinksTable.findFirst({
      where: eq(setupLinks.id, setupLink.id),
    }),
  ).resolves.toMatchObject({ enabled: false });
  await expect(invitations(first, null).accept(link)).rejects.toMatchObject({
    code: "CONFLICT",
  });
  await client(hostManager, host).projects.reopen({
    projectId,
    reason: "Reopened after the archive check",
  });
  await expect(
    invitations(second, null).accept({
      invitationId: secondInvite.id,
      secret: secondSecret,
    }),
  ).rejects.toMatchObject({ code: "CONFLICT" });
  await expect(
    invitations().resend({ locale: "en-GB", invitationId: link.invitationId }),
  ).rejects.toMatchObject({ code: "CONFLICT" });
  expect(await membershipRole(first)).toBeUndefined();
  expect(await membershipRole(second, other)).toBeUndefined();
  expect((await issue(first)).result.id === link.invitationId).toBe(false);
});
