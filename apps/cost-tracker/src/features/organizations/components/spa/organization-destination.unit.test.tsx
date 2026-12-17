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

beforeEach(() => {
  vi.resetAllMocks();
});

it("leaves Organization recovery in place without an active Membership", async () => {
  mocks.hasOrganizationMembership.mockResolvedValue(false);

  await expect(OrganizationDestination()).resolves.toBeNull();

  expect(mocks.listMemberships).not.toHaveBeenCalled();
});

it.each([ORGANIZATION_ROLES.ProjectCoordinator, ORGANIZATION_ROLES.Participant])(
  "renders no Organization staff management for %s",
  async (role) => {
    mocks.hasOrganizationMembership.mockResolvedValue(true);
    mocks.getSession.mockResolvedValue({
      session: { activeOrganizationId: "org-a" },
    });
    mocks.listMemberships.mockResolvedValue([
      { id: "org-a", name: "Alpha", role },
    ]);

    await expect(OrganizationDestination()).resolves.toBeNull();
  },
);
