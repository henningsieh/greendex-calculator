// @vitest-environment node

import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  hasOrganizationMembership: vi.fn(),
  listMemberships: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/session", () => ({
  hasOrganizationMembership: mocks.hasOrganizationMembership,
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
