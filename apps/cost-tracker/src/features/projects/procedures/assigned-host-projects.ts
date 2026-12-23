import "server-only";
import {
  coordinationAssignmentFilter,
  type ProjectScopeExecutor,
} from "@greendex/auth/project-coordination";
import { db } from "@greendex/database";
import { projectsTable } from "@greendex/database/schema";
import { and, eq } from "drizzle-orm";

/**
 * Hosted Projects in one Organization explicitly assigned to one coordinator.
 * DB-only helper shared by procedure gates so every gate enforces the same
 * assignment scope. Assignment scope narrows Hosted discovery: it never
 * widens it. Archive selection belongs to the list filters, not assignment
 * discovery, so archived assignments remain reachable.
 */
export async function assignedHostProjectIds(
  userId: string,
  organizationId: string,
  executor: ProjectScopeExecutor = db,
): Promise<string[]> {
  const rows = await executor
    .select({ id: projectsTable.id })
    .from(projectsTable)
    .where(
      and(
        eq(projectsTable.organizationId, organizationId),
        coordinationAssignmentFilter(executor, userId, organizationId, {
          side: "host",
          id: projectsTable.id,
        }),
      ),
    );
  return rows.map(({ id }) => id);
}
