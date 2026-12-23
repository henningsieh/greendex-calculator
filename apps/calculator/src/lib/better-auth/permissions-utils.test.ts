import {
  calculatorOrganizationRoles,
  ORGANIZATION_ROLES,
  type OrganizationRole,
  type ProjectPermission,
} from "@greendex/auth/permissions";
import { beforeEach, expect, it, vi } from "vitest";

import { useProjectPermissions } from "./permissions-utils";

const hooks = vi.hoisted(() => ({
  useSession: vi.fn(),
  useActiveMember: vi.fn(),
}));
vi.mock("@/lib/better-auth/auth-client", () => ({
  authClient: {
    ...hooks,
    organization: {
      checkRolePermission: ({
        role,
        permissions,
      }: {
        role: OrganizationRole;
        permissions: { project: ProjectPermission[] };
      }) => calculatorOrganizationRoles[role].authorize(permissions).success,
    },
  },
}));

const { OrganizationOwner, OrganizationAdmin, ProjectCoordinator, Participant } =
  ORGANIZATION_ROLES;
const userId = "current-user";

beforeEach(() => {
  vi.clearAllMocks();
});

it.each([
  [ProjectCoordinator, true, userId, [false, true, true, false]],
  [ProjectCoordinator, false, userId, [false, false, false, false]],
  [ProjectCoordinator, true, "other-user", [false, false, false, false]],
  [ProjectCoordinator, false, "other-user", [false, false, false, false]],
  [
    `${ProjectCoordinator},${OrganizationOwner}`,
    false,
    userId,
    [true, true, true, true],
  ],
  [
    `${ProjectCoordinator},${OrganizationAdmin}`,
    false,
    userId,
    [true, true, true, false],
  ],
  [OrganizationOwner, false, "other-user", [true, true, true, true]],
  [OrganizationAdmin, false, "other-user", [true, true, true, false]],
  [Participant, false, userId, [false, true, false, false]],
  [
    `${ProjectCoordinator},${Participant}`,
    false,
    userId,
    [false, true, false, false],
  ],
] as const)(
  "checks project permissions for %s (verified: %s, assignee: %s)",
  (role, emailVerified, assignee, expected) => {
    hooks.useSession.mockReturnValue({
      data: { user: { id: userId, emailVerified } },
    });
    hooks.useActiveMember.mockReturnValue({ data: { userId, role } });

    const { canCreate, canRead, canUpdate, canDelete } = useProjectPermissions({
      hostAssignments: [{ userId: assignee }],
    });

    expect([canCreate, canRead, canUpdate, canDelete]).toEqual(expected);
  },
);
