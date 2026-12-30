import { clientSideHasPermission } from "better-auth/client/plugins";
import { describe, expect, it } from "vitest";

import {
  ORGANIZATION_ROLES,
  calculatorOrganizationRoles,
  costTrackerOrganizationRoles,
} from "./permissions";
import {
  PROJECT_PARTICIPATION_CREATE,
  evaluateProjectScopeAccess,
  type ProjectScopeDenial,
} from "./project-authorization";

const partnerOrganizationId = "partner-organization";
const hostOrganizationId = "host-organization";

describe("Cost Tracker Participation creation grants", () => {
  const {
    OrganizationOwner,
    OrganizationAdmin,
    ProjectCoordinator,
    Participant,
  } = ORGANIZATION_ROLES;

  it.each([
    { role: OrganizationOwner, granted: true },
    { role: OrganizationAdmin, granted: true },
    { role: ProjectCoordinator, granted: true },
    { role: Participant, granted: false },
    { role: [OrganizationOwner, Participant].join(","), granted: true },
    { role: [OrganizationAdmin, ProjectCoordinator].join(","), granted: true },
    { role: [Participant, ProjectCoordinator].join(","), granted: true },
  ])(
    "Membership '$role' grants Participation creation: $granted",
    ({ role, granted }) => {
      expect(
        clientSideHasPermission({
          role,
          options: { roles: costTrackerOrganizationRoles },
          permissions: PROJECT_PARTICIPATION_CREATE,
        }),
      ).toBe(granted);
    },
  );
});

describe("Project Partnership scope decision matrix", () => {
  const {
    OrganizationOwner,
    OrganizationAdmin,
    ProjectCoordinator,
    Participant,
  } = ORGANIZATION_ROLES;
  type Membership = "missing" | "organizationWide" | "assignmentBound";
  const memberships: { kind: Membership; roles: (string | null)[] }[] = [
    { kind: "missing", roles: [null, ""] },
    {
      kind: "organizationWide",
      roles: [
        OrganizationOwner,
        OrganizationAdmin,
        [OrganizationOwner, OrganizationAdmin].join(","),
        [ProjectCoordinator, OrganizationOwner].join(","),
        [Participant, OrganizationOwner].join(","),
        [ProjectCoordinator, OrganizationAdmin].join(","),
        [Participant, OrganizationAdmin].join(","),
        [OrganizationOwner, OrganizationAdmin, ProjectCoordinator].join(","),
        [OrganizationOwner, OrganizationAdmin, Participant].join(","),
        [ProjectCoordinator, Participant, OrganizationOwner].join(","),
        [ProjectCoordinator, Participant, OrganizationAdmin].join(","),
        [
          ProjectCoordinator,
          Participant,
          OrganizationAdmin,
          OrganizationOwner,
        ].join(","),
      ],
    },
    {
      kind: "assignmentBound",
      roles: [
        ProjectCoordinator,
        Participant,
        [Participant, ProjectCoordinator].join(","),
      ],
    },
  ];
  type Outcome = ProjectScopeDenial | "permitted";
  const activeScopes: {
    scope: string;
    activeOrganizationId: string | null;
    knownPartner: ProjectScopeDenial | null;
    absentPartner: ProjectScopeDenial;
  }[] = [
    {
      scope: "absent",
      activeOrganizationId: null,
      knownPartner: "MISSING_ACTIVE_ORGANIZATION",
      absentPartner: "MISSING_ACTIVE_ORGANIZATION",
    },
    {
      scope: "hosting",
      activeOrganizationId: hostOrganizationId,
      knownPartner: "HOSTING_SIDE",
      absentPartner: "HOSTING_SIDE",
    },
    {
      scope: "partner",
      activeOrganizationId: partnerOrganizationId,
      knownPartner: null,
      absentPartner: "UNRELATED_ORGANIZATION",
    },
    {
      scope: "unrelated",
      activeOrganizationId: "unrelated-organization",
      knownPartner: "UNRELATED_ORGANIZATION",
      absentPartner: "UNRELATED_ORGANIZATION",
    },
  ];
  const partnerDecisions: {
    assignedCoordinator: boolean;
    mayCreateParticipation: boolean;
    outcome: Record<Membership, Outcome>;
  }[] = [
    {
      assignedCoordinator: false,
      mayCreateParticipation: false,
      outcome: {
        missing: "MISSING_MEMBERSHIP",
        organizationWide: "PERMISSION_MISSING",
        assignmentBound: "PERMISSION_MISSING",
      },
    },
    {
      assignedCoordinator: true,
      mayCreateParticipation: false,
      outcome: {
        missing: "MISSING_MEMBERSHIP",
        organizationWide: "PERMISSION_MISSING",
        assignmentBound: "PERMISSION_MISSING",
      },
    },
    {
      assignedCoordinator: false,
      mayCreateParticipation: true,
      outcome: {
        missing: "MISSING_MEMBERSHIP",
        organizationWide: "permitted",
        assignmentBound: "ASSIGNMENT_MISSING",
      },
    },
    {
      assignedCoordinator: true,
      mayCreateParticipation: true,
      outcome: {
        missing: "MISSING_MEMBERSHIP",
        organizationWide: "permitted",
        assignmentBound: "permitted",
      },
    },
  ];
  const cases = activeScopes.flatMap(
    ({ scope, activeOrganizationId, knownPartner, absentPartner }) =>
      [
        { partner: "known", id: partnerOrganizationId, refusal: knownPartner },
        { partner: "absent", id: null, refusal: absentPartner },
      ].flatMap(({ partner, id, refusal }) =>
        partnerDecisions.flatMap(({ outcome, ...flags }) =>
          memberships.flatMap(({ kind, roles }) =>
            roles.map((role) => ({
              scope,
              partner,
              membership: role ?? "absent",
              ...flags,
              facts: {
                role,
                activeOrganizationId,
                partnerOrganizationId: id,
                hostOrganizationId,
                ...flags,
              },
              expected: refusal ?? outcome[kind],
            })),
          ),
        ),
      ),
  );

  it.each(cases)(
    "$scope scope, $partner Partner, Membership '$membership', assigned=$assignedCoordinator, permission=$mayCreateParticipation",
    ({ facts, expected }) => {
      expect(evaluateProjectScopeAccess(facts)).toEqual(
        expected === "permitted"
          ? { permitted: true }
          : { permitted: false, reason: expected },
      );
    },
  );
});

describe("Calculator project authorization", () => {
  it.each(Object.values(ORGANIZATION_ROLES))(
    "pins exact project grants for %s",
    (role) => {
      const expected = {
        owner: ["create", "read", "update", "delete"],
        admin: ["create", "read", "update"],
        coordinator: undefined,
        participant: ["read"],
      };
      const statements = calculatorOrganizationRoles[role].statements;
      expect("project" in statements ? statements.project : undefined).toEqual(
        expected[role],
      );
    },
  );
});
