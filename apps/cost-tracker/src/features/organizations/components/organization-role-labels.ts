import {
  ORGANIZATION_ROLES,
  type OrganizationRole,
} from "@greendex/auth/permissions";

export const ROLE_MESSAGE_KEYS = {
  [ORGANIZATION_ROLES.OrganizationOwner]: "roles.owner",
  [ORGANIZATION_ROLES.OrganizationAdmin]: "roles.admin",
  [ORGANIZATION_ROLES.ProjectCoordinator]: "roles.coordinator",
  [ORGANIZATION_ROLES.Participant]: "roles.participant",
} as const satisfies Record<OrganizationRole, string>;
