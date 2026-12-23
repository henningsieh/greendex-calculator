import { describe, expect, it } from "vitest";

import { ORGANIZATION_ROLES } from "./organization-roles";
import { calculatorOrganizationRoles } from "./permissions";

function projectActions(
  role: (typeof calculatorOrganizationRoles)[keyof typeof calculatorOrganizationRoles],
): readonly string[] | undefined {
  return "project" in role.statements ? role.statements.project : undefined;
}

describe("calculator role map", () => {
  it("grants Organization Administrator archive but not delete", () => {
    const actions = projectActions(
      calculatorOrganizationRoles[ORGANIZATION_ROLES.OrganizationAdmin],
    );
    expect(
      calculatorOrganizationRoles.admin.authorize({
        calculatorProjectLifecycle: ["archive"],
      }).success,
    ).toBe(true);
    expect(actions).not.toContain("delete");
  });

  it("does not grant organization-wide Project actions to a Project Coordinator", () => {
    const coordinator = projectActions(
      calculatorOrganizationRoles[ORGANIZATION_ROLES.ProjectCoordinator],
    );
    expect(coordinator).toBeUndefined();
  });

  it("keeps Participant read-only", () => {
    expect(
      projectActions(calculatorOrganizationRoles[ORGANIZATION_ROLES.Participant]),
    ).toEqual(["read"]);
  });

  it("grants Organization Owner everything", () => {
    const actions = projectActions(
      calculatorOrganizationRoles[ORGANIZATION_ROLES.OrganizationOwner],
    );
    expect(actions).toEqual(["create", "read", "update", "delete"]);
  });
});
