import { hasOrganizationRole } from "@greendex/auth";
import { ORGANIZATION_ROLES } from "@greendex/auth/permissions";
import {
  activeProjectMembershipRole,
  coordinationAssignmentFilter,
  currentCoordinationAssignmentFilter,
  projectCoordinationScope,
  type ProjectScopeExecutor,
} from "@greendex/auth/project-coordination";
import { activateCoordinatorAssignment, db } from "@greendex/database";
import {
  member,
  partnerCoordinatorAssignmentsTable as assignments,
  projectPartnerOrganizationsTable as partnerships,
  projectsTable as projects,
  user,
} from "@greendex/database/schema";
import { openapi } from "@orpc/openapi";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";

import { requireCostTrackerRole } from "@/features/organizations/roles";
import { PartnerCoordinatorInputSchema } from "@/features/partnerships/validation-schemas";
import { requireHostCoordination } from "@/features/projects/procedures/coordination";
import { lockActiveProject } from "@/features/projects/procedures/project-lock";
import {
  createSituationErrors,
  type ScopeErrorConstructors,
} from "@/lib/orpc/errors";
import { authorized } from "@/lib/orpc/middleware";

type Denial = ScopeErrorConstructors;

/** Verifies both the active Organization and the actor's persisted staff scope. */
export async function requirePartnerCoordination(
  partnershipId: string,
  actorId: string,
  activeOrganizationId: string | null | undefined,
  errors: Denial,
  distinguishMissing = false,
  executor: ProjectScopeExecutor = db,
) {
  const situation = createSituationErrors(errors);
  if (!activeOrganizationId) throw situation.selectOrganization();
  const [scope] = await executor
    .select({
      projectId: partnerships.projectId,
      partnerId: partnerships.organizationId,
      hostId: projects.organizationId,
      projectArchived: projects.costTrackerArchived,
    })
    .from(partnerships)
    .innerJoin(projects, eq(projects.id, partnerships.projectId))
    .where(eq(partnerships.id, partnershipId))
    .limit(1);
  if (!scope) throw situation.partnershipNotFound();
  if (
    activeOrganizationId !== scope.partnerId &&
    activeOrganizationId !== scope.hostId
  )
    throw distinguishMissing
      ? situation.accessDenied()
      : situation.partnershipNotFound();
  const role = await activeProjectMembershipRole(
    executor,
    actorId,
    activeOrganizationId,
  );
  if (!role) throw situation.notMember();
  const coordination = projectCoordinationScope(role);
  if (coordination === "organization")
    return { ...scope, organizationManager: true };
  if (coordination !== "assigned") throw situation.partnerCoordinationRequired();
  if (activeOrganizationId === scope.partnerId) {
    const [assignment] = await executor
      .select({ id: partnerships.id })
      .from(partnerships)
      .where(
        and(
          eq(partnerships.id, partnershipId),
          coordinationAssignmentFilter(executor, actorId, activeOrganizationId, {
            side: "partner",
            id: partnershipId,
          }),
        ),
      )
      .limit(1);
    if (assignment) return { ...scope, organizationManager: false };
  } else {
    await requireHostCoordination(
      scope.projectId,
      actorId,
      activeOrganizationId,
      errors,
      executor,
    );
    return { ...scope, organizationManager: false };
  }
  throw situation.partnerCoordinationRequired();
}

/** Only show managers assignments for current members of this Partner Organization. */
export async function readPartnerOrganizers(
  scope: Awaited<ReturnType<typeof requirePartnerCoordination>>,
  partnershipId: string,
) {
  if (!scope.organizationManager) return null;
  return db
    .selectDistinct({ userId: user.id, name: user.name, email: user.email })
    .from(assignments)
    .innerJoin(user, eq(user.id, assignments.userId))
    .where(
      and(
        eq(assignments.partnershipId, partnershipId),
        currentCoordinationAssignmentFilter(db, assignments),
      ),
    )
    .orderBy(asc(user.name), asc(user.id));
}

/** Organization owners/admins appoint and revoke Partner coordinators without altering roles. */
export const assignPartnerCoordinator = authorized
  .input(PartnerCoordinatorInputSchema)
  .output(z.object({ assigned: z.literal(true) }))
  .meta(
    openapi({
      tags: ["Partnerships"],
      summary: "Assign a coordinator to a partnership",
    }),
  )
  .handler(async ({ input, context, errors }) => {
    const situation = createSituationErrors(errors);
    const orgId = context.session.activeOrganizationId;
    if (!orgId) throw situation.selectOrganization();
    const [partnership] = await db
      .select({
        organizationId: partnerships.organizationId,
        projectId: partnerships.projectId,
      })
      .from(partnerships)
      .innerJoin(projects, eq(projects.id, partnerships.projectId))
      .where(eq(partnerships.id, input.partnershipId))
      .limit(1);
    if (!partnership || partnership.organizationId !== orgId)
      throw situation.partnershipNotFound();
    const [actor] = await db
      .select({ role: member.role })
      .from(member)
      .where(
        and(eq(member.organizationId, orgId), eq(member.userId, context.user.id)),
      )
      .limit(1);
    if (!actor) throw situation.notMember();
    if (!(
      hasOrganizationRole(actor.role, ORGANIZATION_ROLES.OrganizationOwner) ||
      hasOrganizationRole(actor.role, ORGANIZATION_ROLES.OrganizationAdmin)
    ))
      throw situation.organizationManagementRequired();
    await db.transaction(async (tx) => {
      await lockActiveProject(tx, partnership.projectId, errors);
      const [current] = await tx
        .select({ id: partnerships.id })
        .from(partnerships)
        .where(
          and(
            eq(partnerships.id, input.partnershipId),
            eq(partnerships.projectId, partnership.projectId),
            eq(partnerships.organizationId, orgId),
          ),
        )
        .for("update")
        .limit(1);
      if (!current) throw situation.partnershipNotFound();
      const [target] = await tx
        .select({ id: member.id, role: member.role })
        .from(member)
        .where(
          and(eq(member.organizationId, orgId), eq(member.userId, input.userId)),
        )
        .for("share")
        .limit(1);
      if (target)
        requireCostTrackerRole(target.role, () =>
          situation.invalidOrganizationRole(),
        );
      if (
        !target ||
        !target.role
          .split(",")
          .some((role) =>
            [
              ORGANIZATION_ROLES.OrganizationOwner,
              ORGANIZATION_ROLES.OrganizationAdmin,
              ORGANIZATION_ROLES.ProjectCoordinator,
            ].some((knownRole) => knownRole === role.trim()),
          )
      )
        throw situation.coordinatorSelectionRequired();
      await activateCoordinatorAssignment(tx, input);
    });
    return { assigned: true as const };
  });

export const removePartnerCoordinator = authorized
  .input(PartnerCoordinatorInputSchema)
  .output(z.object({ removed: z.literal(true) }))
  .meta(
    openapi({
      tags: ["Partnerships"],
      summary: "Remove a coordinator assignment",
    }),
  )
  .handler(async ({ input, context, errors }) => {
    const situation = createSituationErrors(errors);
    const orgId = context.session.activeOrganizationId;
    if (!orgId) throw situation.selectOrganization();
    const [partnership] = await db
      .select({
        organizationId: partnerships.organizationId,
        projectId: partnerships.projectId,
      })
      .from(partnerships)
      .innerJoin(projects, eq(projects.id, partnerships.projectId))
      .where(eq(partnerships.id, input.partnershipId))
      .limit(1);
    if (!partnership || partnership.organizationId !== orgId)
      throw situation.partnershipNotFound();
    const [actor] = await db
      .select({ role: member.role })
      .from(member)
      .where(
        and(eq(member.organizationId, orgId), eq(member.userId, context.user.id)),
      )
      .limit(1);
    if (!actor) throw situation.notMember();
    if (!(
      hasOrganizationRole(actor.role, ORGANIZATION_ROLES.OrganizationOwner) ||
      hasOrganizationRole(actor.role, ORGANIZATION_ROLES.OrganizationAdmin)
    ))
      throw situation.organizationManagementRequired();
    await db.transaction(async (tx) => {
      await lockActiveProject(tx, partnership.projectId, errors);
      const [current] = await tx
        .select({ id: partnerships.id })
        .from(partnerships)
        .where(
          and(
            eq(partnerships.id, input.partnershipId),
            eq(partnerships.projectId, partnership.projectId),
            eq(partnerships.organizationId, orgId),
          ),
        )
        .for("update")
        .limit(1);
      if (!current) throw situation.partnershipNotFound();
      await tx
        .delete(assignments)
        .where(
          and(
            eq(assignments.partnershipId, input.partnershipId),
            eq(assignments.userId, input.userId),
          ),
        );
    });
    return { removed: true as const };
  });
