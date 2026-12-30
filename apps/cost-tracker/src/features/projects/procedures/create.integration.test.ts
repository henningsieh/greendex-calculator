// @vitest-environment node

import { randomUUID } from "node:crypto";

import { ORGANIZATION_ROLES } from "@greendex/auth/permissions";
import type { EUCountryCode } from "@greendex/config/eu-countries";
import { db } from "@greendex/database";
import {
  hostProjectAssignmentsTable,
  member,
  organization,
  projectsTable,
  user,
} from "@greendex/database/schema";
import { ORPCError, createRouterClient } from "@orpc/server";
import { and, eq, inArray } from "drizzle-orm";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const authMocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  hasPermission: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ auth: { api: authMocks } }));
vi.mock("server-only", () => ({}));

import { requireHostCoordination } from "@/features/projects/procedures/coordination";
import { router } from "@/lib/orpc/router";

/** Existing seeded roles prove Participant refusal and staff-owned creation. */
let actor = "";
let host = "";
let otherHost = "";
let unassignedProject = "";
let foreignProject = "";
let participantActor = "";
const roleActors = new Map<string, string>();
const input = {
  name: `New Workshop ${randomUUID()}`,
  startDate: new Date("2027-04-01T00:00:00.000Z"),
  endDate: new Date("2027-04-03T00:00:00.000Z"),
  location: "Berlin",
  country: "DE" as const,
  welcomeMessage: "Welcome!",
};
const client = createRouterClient(router, {
  context: async () => ({ headers: new Headers() }),
});
const creationOperationIds: string[] = [];
const creationActorIds: string[] = [];

function creationRequest(
  details: Partial<Omit<typeof input, "welcomeMessage" | "country">> & {
    country?: EUCountryCode;
    welcomeMessage?: string | null;
  } = {},
) {
  const operationId = randomUUID();
  creationOperationIds.push(operationId);
  return {
    ...input,
    ...details,
    expectedOrganizationId: host,
    operationId,
  };
}

async function createOwnerActor() {
  const id = randomUUID();
  creationActorIds.push(id);
  await db.insert(user).values({
    id,
    name: "Create replay actor",
    email: `${id}@example.invalid`,
    emailVerified: true,
  });
  await db.insert(member).values({
    id: randomUUID(),
    userId: id,
    organizationId: host,
    role: ORGANIZATION_ROLES.OrganizationOwner,
    createdAt: new Date(),
  });
  return id;
}

async function operationProjects(operationId: string) {
  return db
    .select({ id: projectsTable.id, name: projectsTable.name })
    .from(projectsTable)
    .where(
      and(
        eq(projectsTable.organizationId, host),
        eq(projectsTable.creationOperationId, operationId),
      ),
    );
}

function session(activeOrganizationId: string | null, userId = actor) {
  authMocks.getSession.mockResolvedValue({
    session: { id: randomUUID(), userId, activeOrganizationId },
    user: { id: userId, name: "Creator", email: `${actor}@example.org` },
  });
}

async function role() {
  const [row] = await db
    .select({ role: member.role })
    .from(member)
    .where(and(eq(member.userId, actor), eq(member.organizationId, host)));
  return row?.role;
}

async function assignments(userId = actor) {
  return db
    .select({ projectId: hostProjectAssignmentsTable.projectId })
    .from(hostProjectAssignmentsTable)
    .where(eq(hostProjectAssignmentsTable.userId, userId));
}

describe("projects.create", () => {
  beforeAll(async () => {
    const seededActor = await db.query.user.findFirst({
      where: eq(user.email, "seed-participant@example.org"),
    });
    const seededHost = await db.query.organization.findFirst({
      where: eq(organization.slug, "seed-org"),
    });
    const seededOther = await db.query.organization.findFirst({
      where: eq(organization.slug, "seed-partner-org"),
    });
    const seededForeign = await db.query.projectsTable.findFirst({
      where: eq(projectsTable.name, "Seed Partner Project"),
    });
    const seededUnassigned = await db.query.projectsTable.findFirst({
      where: eq(projectsTable.name, "Eco-Innovation Summit"),
    });
    if (
      !seededActor ||
      !seededHost ||
      !seededOther ||
      !seededForeign ||
      !seededUnassigned
    )
      throw new Error("Seed required: run the isolated seeded lifecycle.");
    actor = seededActor.id;
    participantActor = actor;
    for (const [role, email] of [
      [ORGANIZATION_ROLES.OrganizationOwner, "seed-onboarding-owner@example.org"],
      [ORGANIZATION_ROLES.OrganizationAdmin, "seed-onboarding-admin@example.org"],
      [
        ORGANIZATION_ROLES.ProjectCoordinator,
        "seed-invitation-coordinator@example.org",
      ],
    ] as const) {
      const seeded = await db.query.user.findFirst({
        where: eq(user.email, email),
      });
      if (!seeded) throw new Error(`Seed role actor missing: ${email}`);
      roleActors.set(role, seeded.id);
    }
    host = seededHost.id;
    otherHost = seededOther.id;
    unassignedProject = seededUnassigned.id;
    foreignProject = seededForeign.id;
    expect(await role()).toBe(ORGANIZATION_ROLES.Participant);
    expect(await assignments()).toEqual([]);
  });
  beforeEach(async () => {
    vi.clearAllMocks();
    actor = participantActor;
    session(host);
    authMocks.hasPermission.mockResolvedValue({ success: false });
    await db
      .delete(projectsTable)
      .where(
        and(
          eq(projectsTable.organizationId, host),
          eq(projectsTable.name, input.name),
        ),
      );
  });
  afterEach(async () => {
    if (creationOperationIds.length) {
      await db
        .delete(projectsTable)
        .where(
          and(
            eq(projectsTable.organizationId, host),
            inArray(
              projectsTable.creationOperationId,
              creationOperationIds.splice(0),
            ),
          ),
        );
    }
    await db
      .delete(projectsTable)
      .where(
        and(
          eq(projectsTable.organizationId, host),
          eq(projectsTable.name, input.name),
        ),
      );
    if (creationActorIds.length)
      await db.delete(user).where(inArray(user.id, creationActorIds.splice(0)));
  });

  it("refuses Participant creation without writes or role escalation", async () => {
    await expect(client.projects.create(input)).rejects.toMatchObject({
      code: "FORBIDDEN",
      data: { reason: "ORGANIZATION_MANAGEMENT_REQUIRED" },
    });
    expect(await client.projects.scopes()).toEqual({
      hosted: false,
      partner: false,
    });
    expect(await role()).toBe(ORGANIZATION_ROLES.Participant);
    expect(await assignments()).toEqual([]);
    expect(
      await db
        .select({ id: projectsTable.id })
        .from(projectsTable)
        .where(eq(projectsTable.name, input.name)),
    ).toEqual([]);
  });

  it("does not grant Project creation to a Coordinator", async () => {
    actor = roleActors.get(ORGANIZATION_ROLES.ProjectCoordinator)!;
    session(host);
    await expect(client.projects.create(input)).rejects.toMatchObject({
      code: "FORBIDDEN",
      data: { reason: "ORGANIZATION_MANAGEMENT_REQUIRED" },
    });
    expect(await role()).toBe(ORGANIZATION_ROLES.ProjectCoordinator);
    expect(await assignments()).toEqual([]);
    await expect(
      client.projects.get({ projectId: unassignedProject }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("preserves independent Host scope without allowing unassigned or foreign coordination", async () => {
    actor = roleActors.get(ORGANIZATION_ROLES.ProjectCoordinator)!;
    await expect(
      requireHostCoordination(unassignedProject, actor, host, {}),
    ).rejects.toMatchObject({
      data: { reason: "HOST_COORDINATION_REQUIRED" },
    });
    await expect(
      requireHostCoordination(unassignedProject, actor, otherHost, {}),
    ).rejects.toMatchObject({
      data: { reason: "ORGANIZATION_MEMBERSHIP_REQUIRED" },
    });
    const [owned] = await db
      .insert(projectsTable)
      .values({ ...input, organizationId: host })
      .returning({ id: projectsTable.id });
    await db
      .insert(hostProjectAssignmentsTable)
      .values({ projectId: owned.id, userId: actor });
    session(host);
    expect(await client.projects.get({ projectId: owned.id })).toMatchObject({
      relationship: "hosted",
    });
    await expect(
      client.projects.get({ projectId: foreignProject }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      data: { reason: "PROJECT_NOT_FOUND" },
    });
    await expect(client.projects.create(input)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(await assignments()).toEqual([{ projectId: owned.id }]);
  });

  it("distinguishes missing selection, membership, and scoped Project in the shared Hosting guard", async () => {
    const errors = {
      FORBIDDEN: (options: { message: string; data?: { reason: string } }) =>
        new ORPCError("FORBIDDEN", options),
    };
    await expect(
      requireHostCoordination("missing", actor, null, errors),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message:
        "Select an active Organization before accessing Cost Tracker data.",
      data: { reason: "ACTIVE_ORGANIZATION_REQUIRED" },
    });
    await expect(
      requireHostCoordination("missing", "not-a-member", host, errors),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "Membership in the active Organization is required.",
      data: { reason: "ORGANIZATION_MEMBERSHIP_REQUIRED" },
    });
    await expect(
      requireHostCoordination("missing", actor, host, errors),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "Project not found in scope.",
      data: { reason: "PROJECT_NOT_FOUND" },
    });
    expect(await assignments()).toEqual([]);
  });

  it.each([
    ORGANIZATION_ROLES.OrganizationOwner,
    ORGANIZATION_ROLES.OrganizationAdmin,
  ])("keeps %s role while assigning the creator", async (membershipRole) => {
    // projects.create owns assignment creation; pre-existing seed role
    // actors prove it preserves Owner/Admin Memberships without setup writes.
    actor = roleActors.get(membershipRole)!;
    session(host);
    expect(await assignments()).toEqual([]);
    const result = await client.projects.create(input);
    expect(await role()).toBe(membershipRole);
    expect(await assignments()).toEqual([{ projectId: result.id }]);
  });

  it("replays the same operation without a duplicate Project or assignment", async () => {
    actor = roleActors.get(ORGANIZATION_ROLES.OrganizationOwner)!;
    session(host);
    const request = {
      ...input,
      expectedOrganizationId: host,
      operationId: randomUUID(),
    };

    const first = await client.projects.create(request);
    const replay = await client.projects.create(request);

    expect(replay).toEqual(first);
    expect(
      await db
        .select({ id: projectsTable.id })
        .from(projectsTable)
        .where(eq(projectsTable.name, input.name)),
    ).toEqual([first]);
    expect(await assignments()).toEqual([{ projectId: first.id }]);
  });

  it("refuses every changed creation field without writing another Project", async () => {
    actor = roleActors.get(ORGANIZATION_ROLES.OrganizationOwner)!;
    session(host);
    const request = creationRequest();
    const first = await client.projects.create(request);
    const changes: Parameters<typeof creationRequest>[0][] = [
      { name: `${input.name} changed` },
      { startDate: new Date("2027-04-02T00:00:00.000Z") },
      { endDate: new Date("2027-04-04T00:00:00.000Z") },
      { location: "Hamburg" },
      { country: "FR" },
      { welcomeMessage: "Changed welcome" },
      { welcomeMessage: "" },
      { welcomeMessage: null },
    ];

    for (const change of changes) {
      await expect(
        client.projects.create({ ...request, ...change }),
      ).rejects.toMatchObject({
        code: "CONFLICT",
        data: { reason: "PROJECT_CREATION_CONFLICT" },
      });
    }

    expect(await operationProjects(request.operationId)).toEqual([
      { id: first.id, name: input.name },
    ]);
    expect(await assignments()).toEqual([{ projectId: first.id }]);
  });

  it("distinguishes an empty welcome message from null", async () => {
    actor = roleActors.get(ORGANIZATION_ROLES.OrganizationOwner)!;
    session(host);
    const request = creationRequest({ welcomeMessage: null });
    const first = await client.projects.create(request);

    await expect(
      client.projects.create({ ...request, welcomeMessage: "" }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      data: { reason: "PROJECT_CREATION_CONFLICT" },
    });
    expect(await operationProjects(request.operationId)).toEqual([
      { id: first.id, name: input.name },
    ]);
  });

  it("treats omitted and null welcome messages as the same creation payload", async () => {
    actor = roleActors.get(ORGANIZATION_ROLES.OrganizationOwner)!;
    session(host);
    const request = creationRequest({ welcomeMessage: undefined });
    const first = await client.projects.create(request);

    await expect(
      client.projects.create({ ...request, welcomeMessage: null }),
    ).resolves.toEqual(first);
    expect(await operationProjects(request.operationId)).toEqual([
      { id: first.id, name: input.name },
    ]);
  });

  it("checks the expected Organization before replaying an existing receipt", async () => {
    actor = roleActors.get(ORGANIZATION_ROLES.OrganizationOwner)!;
    session(host);
    const request = creationRequest();
    const first = await client.projects.create(request);

    session(otherHost);
    await expect(client.projects.create(request)).rejects.toMatchObject({
      code: "CONFLICT",
      data: { reason: "ORGANIZATION_CHANGED" },
    });

    expect(await operationProjects(request.operationId)).toEqual([
      { id: first.id, name: input.name },
    ]);
    expect(
      await db
        .select({ id: projectsTable.id })
        .from(projectsTable)
        .where(
          and(
            eq(projectsTable.organizationId, otherHost),
            eq(projectsTable.creationOperationId, request.operationId),
          ),
        ),
    ).toEqual([]);
  });

  it.each(["legacy", "Organization-pinned"] as const)(
    "preserves non-idempotent %s creation",
    async (mode) => {
      actor = roleActors.get(ORGANIZATION_ROLES.OrganizationOwner)!;
      session(host);
      const request =
        mode === "legacy" ? input : { ...input, expectedOrganizationId: host };

      const first = await client.projects.create(request);
      const second = await client.projects.create(request);

      expect(second.id).not.toBe(first.id);
      const rows = await db
        .select({
          id: projectsTable.id,
          operationId: projectsTable.creationOperationId,
        })
        .from(projectsTable)
        .where(eq(projectsTable.name, input.name));
      expect(rows).toHaveLength(2);
      expect(new Set(rows.map(({ id }) => id))).toEqual(
        new Set([first.id, second.id]),
      );
      expect(rows.every(({ operationId }) => operationId === null)).toBe(true);
      expect(
        new Set((await assignments()).map(({ projectId }) => projectId)),
      ).toEqual(new Set([first.id, second.id]));
    },
  );

  it("refuses an unauthenticated replay", async () => {
    actor = roleActors.get(ORGANIZATION_ROLES.OrganizationOwner)!;
    session(host);
    const request = creationRequest();
    const first = await client.projects.create(request);

    authMocks.getSession.mockResolvedValue(null);
    await expect(client.projects.create(request)).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      data: { reason: "SESSION_REQUIRED" },
    });
    expect(await operationProjects(request.operationId)).toEqual([
      { id: first.id, name: input.name },
    ]);
  });

  it("refuses a replay after the creator loses Organization-wide authority", async () => {
    actor = await createOwnerActor();
    session(host);
    const request = creationRequest();
    const first = await client.projects.create(request);

    await db
      .update(member)
      .set({ role: ORGANIZATION_ROLES.Participant })
      .where(and(eq(member.userId, actor), eq(member.organizationId, host)));
    await expect(client.projects.create(request)).rejects.toMatchObject({
      code: "FORBIDDEN",
      data: { reason: "ORGANIZATION_MANAGEMENT_REQUIRED" },
    });

    expect(await role()).toBe(ORGANIZATION_ROLES.Participant);
    expect(await operationProjects(request.operationId)).toEqual([
      { id: first.id, name: input.name },
    ]);
    expect(await assignments()).toEqual([{ projectId: first.id }]);
  });

  it("does not reactivate a revoked creator assignment on replay", async () => {
    actor = roleActors.get(ORGANIZATION_ROLES.OrganizationOwner)!;
    session(host);
    const request = creationRequest();
    const first = await client.projects.create(request);
    await db
      .delete(hostProjectAssignmentsTable)
      .where(
        and(
          eq(hostProjectAssignmentsTable.projectId, first.id),
          eq(hostProjectAssignmentsTable.userId, actor),
        ),
      );
    expect(await assignments()).toEqual([]);

    await expect(client.projects.create(request)).resolves.toEqual(first);
    expect(await assignments()).toEqual([]);
  });

  it("replays the original receipt after Calculator-owned Project fields change", async () => {
    actor = roleActors.get(ORGANIZATION_ROLES.OrganizationOwner)!;
    session(host);
    const request = creationRequest();
    const first = await client.projects.create(request);
    const edited = {
      name: `Edited ${input.name}`,
      startDate: new Date("2028-05-01T00:00:00.000Z"),
      endDate: new Date("2028-05-03T00:00:00.000Z"),
      location: "Hamburg",
      country: "FR" as const,
      welcomeMessage: null,
    };
    await db
      .update(projectsTable)
      .set(edited)
      .where(eq(projectsTable.id, first.id));

    await expect(client.projects.create(request)).resolves.toEqual(first);
    expect(
      await db.query.projectsTable.findFirst({
        columns: {
          name: true,
          startDate: true,
          endDate: true,
          location: true,
          country: true,
          welcomeMessage: true,
        },
        where: eq(projectsTable.id, first.id),
      }),
    ).toEqual(edited);
  });

  it("serializes different allowed creators racing on one operation", async () => {
    const owner = roleActors.get(ORGANIZATION_ROLES.OrganizationOwner)!;
    const admin = roleActors.get(ORGANIZATION_ROLES.OrganizationAdmin)!;
    actor = owner;
    const request = creationRequest();
    authMocks.getSession.mockImplementation(
      async ({ headers }: { headers: Headers }) => {
        const userId = headers.get("x-test-user-id");
        if (!userId) return null;
        return {
          session: {
            id: randomUUID(),
            userId,
            activeOrganizationId: host,
          },
          user: {
            id: userId,
            name: "Creator",
            email: `${userId}@example.org`,
          },
        };
      },
    );
    const clientFor = (userId: string) =>
      createRouterClient(router, {
        context: async () => ({
          headers: new Headers({ "x-test-user-id": userId }),
        }),
      });

    const [ownerResult, adminResult] = await Promise.all([
      clientFor(owner).projects.create(request),
      clientFor(admin).projects.create(request),
    ]);

    expect(adminResult).toEqual(ownerResult);
    expect(await operationProjects(request.operationId)).toEqual([
      { id: ownerResult.id, name: input.name },
    ]);
    const createdAssignments = await db
      .select({ userId: hostProjectAssignmentsTable.userId })
      .from(hostProjectAssignmentsTable)
      .where(eq(hostProjectAssignmentsTable.projectId, ownerResult.id));
    expect(createdAssignments).toHaveLength(1);
    expect([owner, admin]).toContain(createdAssignments[0]?.userId);
  });

  it("rejects absent membership, wrong active Organization, no active Organization and unauthenticated calls without writes", async () => {
    session(otherHost);
    await expect(client.projects.create(input)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    session(null);
    await expect(client.projects.create(input)).rejects.toMatchObject({
      code: "BAD_REQUEST",
      data: { reason: "ACTIVE_ORGANIZATION_REQUIRED" },
    });
    session(host, "not-a-member");
    await expect(client.projects.create(input)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    authMocks.getSession.mockResolvedValue(null);
    await expect(client.projects.create(input)).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    expect(await assignments()).toEqual([]);
    expect(await role()).toBe(ORGANIZATION_ROLES.Participant);
  });

  it("rejects invalid details and server-owned fields", async () => {
    await expect(
      client.projects.create({ ...input, country: "US" as "DE" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      client.projects.create({ ...input, endDate: new Date("2027-03-01") }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      client.projects.create({
        ...input,
        organizationId: otherHost,
      } as typeof input),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(await assignments()).toEqual([]);
  });
});
