import {
  activeProjectMembershipRole,
  projectCoordinationScope,
} from "@greendex/auth/project-coordination";
import { db } from "@greendex/database";

export async function canViewOrganizationDashboardData(
  actor: {
    user: { id: string };
    session: { activeOrganizationId?: string | null };
  } | null,
  organizationId: string,
) {
  if (!organizationId || actor?.session.activeOrganizationId !== organizationId)
    return false;

  const role = await activeProjectMembershipRole(
    db,
    actor.user.id,
    organizationId,
  );
  return role != null && projectCoordinationScope(role) === "organization";
}
