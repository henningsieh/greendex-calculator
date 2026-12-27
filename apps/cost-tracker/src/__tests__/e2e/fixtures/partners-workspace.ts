import { createHash, randomUUID } from "node:crypto";

import {
  ORGANIZATION_ROLES,
  type OrganizationRole,
} from "@greendex/auth/permissions";
import { db } from "@greendex/database";
import {
  account,
  hostProjectAssignmentsTable,
  member,
  organization,
  partnerOrganizationSetupLinksTable as setupLinks,
  projectParticipantsTable,
  projectPartnerOrganizationsTable as partnerships,
  projectsTable,
  user,
} from "@greendex/database/schema";
import type { Page } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import { and, eq, inArray } from "drizzle-orm";

import { expect, registerPrivateValues } from "./artifact-privacy";
import { postSignInWithRateLimitRetry } from "./rate-limit-retry";

type InvitationStatus = "open" | "used" | "expired" | "closed";
type Country = (typeof projectsTable.$inferInsert)["country"];

export class PartnersWorkspaceFixture {
  readonly suffix = randomUUID();
  readonly hostId = randomUUID();
  readonly userId = randomUUID();
  readonly email = `partners-${this.suffix}@example.invalid`;
  readonly password = randomUUID();
  readonly #hostMembershipId = randomUUID();
  readonly #organizationIds = [this.hostId];
  readonly #projectIds: string[] = [];

  async setup(role: OrganizationRole = ORGANIZATION_ROLES.OrganizationOwner) {
    registerPrivateValues(this.password);
    await db.insert(user).values({
      id: this.userId,
      name: "Partners E2E",
      email: this.email,
      emailVerified: true,
    });
    await db.insert(account).values({
      id: randomUUID(),
      accountId: this.userId,
      userId: this.userId,
      providerId: "credential",
      password: await hashPassword(this.password),
    });
    await db.insert(organization).values({
      id: this.hostId,
      name: `Host ${this.suffix}`,
      slug: this.hostId,
      country: "DE",
      createdAt: new Date(),
    });
    return this.addMembership(this.hostId, role);
  }

  async addMembership(organizationId: string, role: OrganizationRole) {
    const id =
      organizationId === this.hostId ? this.#hostMembershipId : randomUUID();
    await db.insert(member).values({
      id,
      userId: this.userId,
      organizationId,
      role,
      createdAt: new Date(),
    });
  }

  async addOrganization(name: string, country: Country = "DE") {
    const id = randomUUID();
    this.#organizationIds.push(id);
    await db.insert(organization).values({
      id,
      name: `${name} ${this.suffix}`,
      slug: id,
      country,
      createdAt: new Date(),
    });
    return { id, name: `${name} ${this.suffix}`, country };
  }

  async addProject(
    label: string,
    options: { archived?: boolean; organizationId?: string } = {},
  ) {
    const id = randomUUID();
    const name = `${label} ${this.suffix}`;
    this.#projectIds.push(id);
    await db.insert(projectsTable).values({
      id,
      name,
      organizationId: options.organizationId ?? this.hostId,
      costTrackerArchived: options.archived ?? false,
      startDate: new Date("2026-09-01T00:00:00.000Z"),
      endDate: new Date("2026-09-03T00:00:00.000Z"),
      location: "Berlin",
      country: "DE",
    });
    return { id, name };
  }

  async assignCoordinator(projectId: string) {
    await db.insert(hostProjectAssignmentsTable).values({
      projectId,
      userId: this.userId,
      organizationId: this.hostId,
      membershipId: this.#hostMembershipId,
    });
  }

  async addAssignment(
    projectId: string,
    organizationId: string,
    assignedAt: Date,
  ) {
    await db.insert(partnerships).values({
      projectId,
      organizationId,
      createdAt: assignedAt,
      updatedAt: assignedAt,
    });
  }

  async removeAssignment(projectId: string, organizationId: string) {
    await db
      .delete(partnerships)
      .where(
        and(
          eq(partnerships.projectId, projectId),
          eq(partnerships.organizationId, organizationId),
          inArray(partnerships.projectId, this.#projectIds),
        ),
      );
  }

  async assignedProjects(organizationId: string) {
    return db
      .select({ projectId: partnerships.projectId })
      .from(partnerships)
      .where(
        and(
          eq(partnerships.organizationId, organizationId),
          inArray(partnerships.projectId, this.#projectIds),
        ),
      );
  }

  async addParticipation(projectId: string, representedOrganizationId: string) {
    await db.insert(projectParticipantsTable).values({
      projectId,
      representedOrganizationId,
      displayName: "Referenced Participation",
    });
  }

  async addInvitation(
    projectId: string,
    status: InvitationStatus,
    label: string = status,
  ) {
    const id = randomUUID();
    const email = this.recipientEmail(label);
    const now = Date.now();
    const expiresAt = new Date(
      now + (status === "expired" ? -1 : 1) * 86_400_000,
    );
    const secret = randomUUID();
    registerPrivateValues(secret);
    await db.insert(setupLinks).values({
      id,
      projectId,
      recipientEmail: email,
      enabled: status !== "closed",
      consumedAt: status === "used" ? new Date(now) : null,
      expiresAt,
      createdByUserId: this.userId,
      secretHash: createHash("sha256").update(secret).digest("hex"),
    });
    return { id, email, expiresAt };
  }

  recipientEmail(label: string) {
    return `${label}-${this.suffix}@example.invalid`;
  }

  async signIn(page: Page) {
    const signIn = await postSignInWithRateLimitRetry(
      page.request,
      this.email,
      this.password,
    );
    expect(signIn.ok(), "Partners fixture sign-in succeeded").toBe(true);
    const active = await page.request.post("/api/auth/organization/set-active", {
      headers: { Origin: new URL(signIn.url()).origin },
      data: { organizationId: this.hostId },
    });
    expect(
      active.ok(),
      "Partners fixture activated its Hosting Organization",
    ).toBe(true);
  }

  async teardown() {
    if (this.#projectIds.length) {
      await db
        .delete(setupLinks)
        .where(inArray(setupLinks.projectId, this.#projectIds));
      await db
        .delete(projectsTable)
        .where(inArray(projectsTable.id, this.#projectIds));
    }
    await db
      .delete(organization)
      .where(inArray(organization.id, this.#organizationIds));
    await db.delete(user).where(eq(user.id, this.userId));
  }
}
