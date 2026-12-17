// @vitest-environment node

import { ORGANIZATION_ROLES } from "@greendex/auth/permissions";
import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  hasOrganizationMembership: vi.fn(),
  getSession: vi.fn(),
  listMemberships: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/session", () => ({
  hasOrganizationMembership: mocks.hasOrganizationMembership,
  getSession: mocks.getSession,
}));
vi.mock(
  "@/features/organizations/components/spa/organization-restricted",
  () => ({
    OrganizationRestricted: () => null,
  }),
);
vi.mock("@/lib/orpc/orpc", () => ({
  orpc: {
    organizations: { listMemberships: mocks.listMemberships },
  },
  orpcQuery: {
    organizations: {
      getSettings: { queryOptions: () => ({ queryKey: ["settings"] }) },
      listMembers: { queryOptions: () => ({ queryKey: ["members"] }) },
      listPendingInvitations: {
        queryOptions: () => ({ queryKey: ["invitations"] }),
      },
    },
  },
}));

import { OrganizationDestination } from "@/features/organizations/components/spa/organization-destination";
import { OrganizationRestricted } from "@/features/organizations/components/spa/organization-restricted";

beforeEach(() => {
  vi.resetAllMocks();
});

it("leaves Organization recovery in place without an active Membership", async () => {
  mocks.hasOrganizationMembership.mockResolvedValue(false);

  await expect(OrganizationDestination()).resolves.toBeNull();

  expect(mocks.listMemberships).not.toHaveBeenCalled();
});

it.each([ORGANIZATION_ROLES.ProjectCoordinator, ORGANIZATION_ROLES.Participant])(
  "shows the restricted Organization notice for %s",
  async (role) => {
    mocks.hasOrganizationMembership.mockResolvedValue(true);
    mocks.getSession.mockResolvedValue({
      session: { activeOrganizationId: "org-a" },
    });
    mocks.listMemberships.mockResolvedValue([
      { id: "org-a", name: "Alpha", role },
    ]);

    const result = await OrganizationDestination();

    expect(result).not.toBeNull();
    expect(result?.type).toBe(OrganizationRestricted);
    expect(result?.props).toMatchObject({
      activeOrganizationId: "org-a",
      organizations: [{ id: "org-a", name: "Alpha", role }],
      showSwitcher: role === ORGANIZATION_ROLES.ProjectCoordinator,
    });
  },
);
