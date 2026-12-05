import {
  ORGANIZATION_ROLES,
  parseOrganizationRoles,
} from "@greendex/auth/permissions";

import type { StaffRole } from "@/features/organizations/types";

export const STAFF_ROLES = [
  ORGANIZATION_ROLES.OrganizationOwner,
  ORGANIZATION_ROLES.OrganizationAdmin,
] as const;

export function staffInvitationGrantRoles(
  membershipRole: string | null | undefined,
): readonly StaffRole[] {
  const roles = parseOrganizationRoles(membershipRole ?? "");
  if (roles.includes(ORGANIZATION_ROLES.OrganizationOwner)) return STAFF_ROLES;
  if (roles.includes(ORGANIZATION_ROLES.OrganizationAdmin))
    return [ORGANIZATION_ROLES.OrganizationAdmin];
  return [];
}

export function canManageStaffInvitations(
  membershipRole: string | null | undefined,
): boolean {
  return staffInvitationGrantRoles(membershipRole).length > 0;
}
