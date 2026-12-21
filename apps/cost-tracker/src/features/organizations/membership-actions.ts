import {
  costTrackerOrganizationRoles,
  ORGANIZATION_ROLES,
  parseOrganizationRoles,
} from "@greendex/auth/permissions";

const owner = ORGANIZATION_ROLES.OrganizationOwner;

export function membershipActions(actorRole: string, targetRole: string) {
  const actorRoles = parseOrganizationRoles(actorRole);
  const actorIsOwner = actorRoles.includes(owner);
  const targetIsOwner = parseOrganizationRoles(targetRole).includes(owner);
  const mayManageTarget = !targetIsOwner || actorIsOwner;
  const hasPermission = (action: "update" | "delete") =>
    actorRoles.some(
      (role) =>
        costTrackerOrganizationRoles[role].authorize({ member: [action] })
          .success,
    );

  // Better Auth reserves edits to an Owner or grants of the Owner role for Owners.
  return {
    canUpdate: mayManageTarget && hasPermission("update"),
    canRemove: mayManageTarget && hasPermission("delete"),
    roleChoices: Object.values(ORGANIZATION_ROLES).filter(
      (role) => role !== owner || actorIsOwner,
    ),
  };
}
