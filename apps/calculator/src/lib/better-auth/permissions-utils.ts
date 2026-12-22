/**
 * Client-side permission utilities
 *
 * These utilities help check permissions in the UI without making server requests.
 * They use Better Auth's checkRolePermission for synchronous role-based checks.
 *
 * Note: For server-side or dynamic role checks, use auth.api.hasPermission instead.
 */

import {
  hasOrganizationRole,
  type ProjectPermission,
} from "@greendex/auth/permissions";

import {
  canonicalCalculatorRole,
  MEMBER_ROLES,
  type MemberRole,
} from "@/features/organizations/types";
import { authClient } from "@/lib/better-auth/auth-client";

/**
 * Determine whether a role has all specified project permissions via a client-side check.
 *
 * This check is performed client-side and does not account for server-side or dynamic roles.
 *
 * @param role - The member role to evaluate
 * @param permissions - The project permissions to require
 * @returns `true` if the role has all specified project permissions, `false` otherwise.
 */
function checkProjectPermission(
  role: MemberRole,
  permissions: ProjectPermission[],
): boolean {
  return authClient.organization.checkRolePermission({
    role,
    permissions: {
      project: permissions,
    },
  });
}

/**
 * Hook to check if current user can perform project actions
 *
 * @returns Object with permission check functions and current role
 *
 * @example
 * ```tsx
 * function ProjectActions() {
 *   const { canCreate, canUpdate, canDelete, role } = useProjectPermissions();
 *
 *   return (
 *     <div>
 *       {canCreate && <Button>New Project</Button>}
 *       {canUpdate && <Button>Edit</Button>}
 *       {canDelete && <Button>Delete</Button>}
 *     </div>
 *   );
 * }
 * ```
 */
export function useProjectPermissions(project?: {
  hostAssignments: readonly { userId: string }[];
}) {
  // Get session and active organization
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const { data: activeOrg, isPending: orgPending } =
    authClient.useActiveOrganization();

  // Default to least privileged role
  let storedRole: string = MEMBER_ROLES.Participant;

  // Find current user's role in the active organization
  if (activeOrg && session?.user?.id) {
    const currentMember = activeOrg.members.find(
      (member) => member.userId === session.user.id,
    );
    if (currentMember?.role) {
      storedRole = currentMember.role;
    }
  }

  const role = canonicalCalculatorRole(storedRole) ?? MEMBER_ROLES.Participant;
  const assigned = Boolean(
    session?.user.id &&
    project?.hostAssignments.some(({ userId }) => userId === session.user.id),
  );
  const canCoordinate =
    assigned && hasOrganizationRole(storedRole, MEMBER_ROLES.ProjectCoordinator);
  const isPending = sessionPending || orgPending;

  return {
    role,
    isPending,
    canCreate: checkProjectPermission(role, ["create"]),
    canRead: checkProjectPermission(role, ["read"]) || canCoordinate,
    canUpdate: checkProjectPermission(role, ["update"]) || canCoordinate,
    canDelete: checkProjectPermission(role, ["delete"]),
  };
}
