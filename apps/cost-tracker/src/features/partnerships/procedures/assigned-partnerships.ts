import "server-only";
import {
  activeProjectMembershipRole,
  coordinationAssignmentFilter,
  projectCoordinationScope,
  type ProjectScopeExecutor,
} from "@greendex/auth/project-coordination";
import { db } from "@greendex/database";
import { projectPartnerOrganizationsTable as partnerships } from "@greendex/database/schema";
import { and, eq } from "drizzle-orm";

/**
 * Partnerships in one Organization explicitly assigned to one coordinator.
 * DB-only helper shared by procedure gates and presentation gates so both
 * sides enforce the same assignment scope. Assignment scope narrows Partner
 * discovery: it never widens it.
 */
export async function assignedPartnershipIds(
  userId: string,
  organizationId: string,
  executor: ProjectScopeExecutor = db,
): Promise<string[]> {
  const role = await activeProjectMembershipRole(
    executor,
    userId,
    organizationId,
  );
  if (!role || projectCoordinationScope(role) !== "assigned") return [];
  const rows = await executor
    .select({ id: partnerships.id })
    .from(partnerships)
    .where(
      and(
        eq(partnerships.organizationId, organizationId),
        coordinationAssignmentFilter(executor, userId, organizationId, {
          side: "partner",
          id: partnerships.id,
        }),
      ),
    );
  return rows.map(({ id }) => id);
}
