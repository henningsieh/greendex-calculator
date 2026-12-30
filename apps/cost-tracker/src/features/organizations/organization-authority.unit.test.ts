import {
  ORGANIZATION_ROLES,
  type OrganizationRole,
} from "@greendex/auth/permissions";
import { expect, it } from "vitest";

import { membershipActions } from "./membership-actions";
import {
  canManageStaffInvitations,
  staffInvitationGrantRoles,
} from "./staff-invitation-policy";

const { OrganizationOwner: owner, OrganizationAdmin: admin } = ORGANIZATION_ROLES;
const roles = Object.values(ORGANIZATION_ROLES);

function roleLists(remaining: OrganizationRole[]): OrganizationRole[][] {
  return remaining.flatMap((role) => {
    const rest = roleLists(remaining.filter((other) => other !== role));
    return [[role], ...rest.map((tail) => [role, ...tail])];
  });
}

const memberships = roleLists(roles);

it("limits staff invitations to the highest staff role in each Membership", () => {
  expect(new Set(memberships.map((roles) => roles.join(","))).size).toBe(64);
  for (const actor of memberships) {
    const grants = actor.includes(owner)
      ? [owner, admin]
      : actor.includes(admin)
        ? [admin]
        : [];
    const key = actor.join(",");
    expect(staffInvitationGrantRoles(key), key).toEqual(grants);
    expect(canManageStaffInvitations(key), key).toBe(grants.length > 0);
  }
});

it("reserves changes to Owners and grants of Owner for Owners", () => {
  for (const actor of memberships) {
    for (const target of memberships) {
      const allowed =
        actor.includes(owner) ||
        (actor.includes(admin) && !target.includes(owner));
      const actions = membershipActions(actor.join(","), target.join(","));
      const pair = `${actor} → ${target}`;
      expect(actions.canUpdate, pair).toBe(allowed);
      expect(actions.canRemove, pair).toBe(allowed);
      if (allowed) {
        expect(actions.roleChoices, pair).toEqual(
          actor.includes(owner) ? roles : roles.filter((role) => role !== owner),
        );
      }
    }
  }
});
