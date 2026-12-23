import type { db } from "@greendex/database";
import {
  hostProjectAssignmentsTable as hosted,
  member,
  partnerCoordinatorAssignmentsTable as partner,
  projectParticipantsTable as participations,
  projectsTable as projects,
  user,
} from "@greendex/database/schema";
import { and, eq, exists, or, type SQL, type SQLWrapper } from "drizzle-orm";

import { hasOrganizationRole, ORGANIZATION_ROLES } from "./organization-roles";

export type ProjectScopeExecutor = Pick<typeof db, "select">;

export function projectCoordinationScope(role: string) {
  if (
    hasOrganizationRole(role, ORGANIZATION_ROLES.OrganizationOwner) ||
    hasOrganizationRole(role, ORGANIZATION_ROLES.OrganizationAdmin)
  )
    return "organization";
  if (hasOrganizationRole(role, ORGANIZATION_ROLES.ProjectCoordinator))
    return "assigned";
  return "none";
}

export async function activeProjectMembershipRole(
  executor: ProjectScopeExecutor,
  actorId: string,
  activeOrganizationId: string,
) {
  const [membership] = await executor
    .select({ role: member.role })
    .from(member)
    .where(
      and(
        eq(member.userId, actorId),
        eq(member.organizationId, activeOrganizationId),
      ),
    )
    .limit(1);
  return membership?.role;
}

export function currentCoordinationAssignmentFilter(
  executor: ProjectScopeExecutor,
  assignment: { membershipId: SQLWrapper; assignmentGeneration: SQLWrapper },
) {
  return exists(
    executor
      .select({ id: member.id })
      .from(member)
      .where(
        and(
          eq(member.id, assignment.membershipId),
          eq(member.assignmentGeneration, assignment.assignmentGeneration),
        ),
      ),
  );
}

export function coordinationAssignmentFilter(
  executor: ProjectScopeExecutor,
  actorId: string,
  activeOrganizationId: string,
  target: { side: "host" | "partner"; id: string | SQLWrapper },
) {
  const verified = exists(
    executor
      .select({ id: user.id })
      .from(user)
      .where(and(eq(user.id, actorId), eq(user.emailVerified, true))),
  );
  return target.side === "host"
    ? exists(
        executor
          .select({ id: hosted.projectId })
          .from(hosted)
          .where(
            and(
              eq(hosted.projectId, target.id),
              eq(hosted.userId, actorId),
              eq(hosted.organizationId, activeOrganizationId),
              currentCoordinationAssignmentFilter(executor, hosted),
              verified,
            ),
          ),
      )
    : exists(
        executor
          .select({ id: partner.partnershipId })
          .from(partner)
          .where(
            and(
              eq(partner.partnershipId, target.id),
              eq(partner.userId, actorId),
              eq(partner.organizationId, activeOrganizationId),
              currentCoordinationAssignmentFilter(executor, partner),
              verified,
            ),
          ),
      );
}

export async function hostedProjectAccessFilter(
  executor: ProjectScopeExecutor,
  actorId: string,
  activeOrganizationId: string,
  action: "read" | "coordinate",
): Promise<SQL | null> {
  const role = await activeProjectMembershipRole(
    executor,
    actorId,
    activeOrganizationId,
  );
  if (!role) return null;
  const scope = projectCoordinationScope(role);
  const owned = eq(projects.organizationId, activeOrganizationId);
  if (scope === "organization") return owned;

  const explicitAssignment =
    scope === "assigned"
      ? coordinationAssignmentFilter(executor, actorId, activeOrganizationId, {
          side: "host",
          id: projects.id,
        })
      : undefined;
  const ownParticipation =
    action === "read" && hasOrganizationRole(role, ORGANIZATION_ROLES.Participant)
      ? exists(
          executor
            .select({ id: participations.id })
            .from(participations)
            .where(
              and(
                eq(participations.projectId, projects.id),
                eq(participations.userId, actorId),
              ),
            ),
        )
      : undefined;
  return explicitAssignment || ownParticipation
    ? and(owned, or(explicitAssignment, ownParticipation))!
    : null;
}
