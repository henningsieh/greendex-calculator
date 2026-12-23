import {
  activeProjectMembershipRole,
  coordinationAssignmentFilter,
  projectCoordinationScope,
} from "@greendex/auth/project-coordination";
import { db } from "@greendex/database";
import { projectsTable as projects } from "@greendex/database/schema";
import { and, eq } from "drizzle-orm";

import {
  createSituationErrors,
  type ScopeErrorConstructors,
} from "@/lib/orpc/errors";

type Denial = ScopeErrorConstructors;

/** Verifies hosted Project membership and explicit Host-side coordination. */
export async function requireHostCoordination(
  projectId: string,
  actorId: string,
  activeOrganizationId: string | null | undefined,
  errors: Denial,
  executor: Pick<typeof db, "select"> = db,
) {
  const situation = createSituationErrors(errors);
  if (!activeOrganizationId) throw situation.selectOrganization();
  const [project] = await executor
    .select({ id: projects.id })
    .from(projects)
    .where(
      and(
        eq(projects.id, projectId),
        eq(projects.organizationId, activeOrganizationId ?? ""),
      ),
    )
    .limit(1);
  const role = await activeProjectMembershipRole(
    executor,
    actorId,
    activeOrganizationId,
  );
  if (!role) throw situation.notMember();
  if (!project) throw situation.projectNotFound();
  const scope = projectCoordinationScope(role);
  if (scope === "organization") return project;
  if (scope === "assigned") {
    const [assigned] = await executor
      .select({ id: projects.id })
      .from(projects)
      .where(
        and(
          eq(projects.id, projectId),
          coordinationAssignmentFilter(executor, actorId, activeOrganizationId, {
            side: "host",
            id: projectId,
          }),
        ),
      )
      .limit(1);
    if (assigned) return project;
  }
  throw situation.hostCoordinationRequired();
}
