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
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const { data: member, isPending: memberPending } = authClient.useActiveMember();
  const storedRole =
    member && member.userId === session?.user.id
      ? member.role
      : MEMBER_ROLES.Participant;

  const role = canonicalCalculatorRole(storedRole) ?? MEMBER_ROLES.Participant;
  const assigned = Boolean(
    session?.user.id &&
    project?.hostAssignments.some(({ userId }) => userId === session.user.id),
  );
  const canCoordinate =
    session?.user.emailVerified === true &&
    assigned &&
    hasOrganizationRole(storedRole, MEMBER_ROLES.ProjectCoordinator);
  const canReadAsParticipant = hasOrganizationRole(
    storedRole,
    MEMBER_ROLES.Participant,
  );
  const isPending = sessionPending || memberPending;

  return {
    role,
    isPending,
    canCreate: checkProjectPermission(role, ["create"]),
    canRead:
      checkProjectPermission(role, ["read"]) ||
      canReadAsParticipant ||
      canCoordinate,
    canUpdate: checkProjectPermission(role, ["update"]) || canCoordinate,
    canDelete: checkProjectPermission(role, ["delete"]),
  };
}
