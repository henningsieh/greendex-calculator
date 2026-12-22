// @vitest-environment node

import { ORGANIZATION_ROLES } from "@greendex/auth/permissions";
import { dehydrate } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  hasOrganizationMembership: vi.fn(),
  getSession: vi.fn(),
  listMemberships: vi.fn(),
  getSettings: vi.fn(),
  listMembers: vi.fn(),
  listPendingInvitations: vi.fn(),
  getQueryClient: vi.fn(),
  queryInputs: vi.fn(),
}));
const workspace = vi.hoisted(() => ({
  OrganizationWorkspace: () => null,
}));

vi.mock("server-only", () => ({}));
vi.mock(import("@greendex/i18n/server"), async (original) => ({
  ...(await original()),
  getLocale: async () => "de",
}));
vi.mock("@/lib/session", () => ({
  hasOrganizationMembership: mocks.hasOrganizationMembership,
  getSession: mocks.getSession,
}));
vi.mock("@/features/organizations/components/spa/organization-workspace", () => ({
  OrganizationWorkspace: workspace.OrganizationWorkspace,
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
      getSettings: {
        queryOptions: (options: { input?: unknown }) => {
          mocks.queryInputs("settings", options?.input);
          return {
            queryKey: ["settings"],
            queryFn: () => mocks.getSettings(),
            retry: false,
          };
        },
      },
      listMembers: {
        queryOptions: (options: { input?: unknown }) => {
          mocks.queryInputs("members", options?.input);
          return {
            queryKey: ["members"],
            queryFn: () => mocks.listMembers(),
            retry: false,
          };
        },
      },
      listPendingInvitations: {
        queryOptions: (options: { input?: unknown }) => {
          mocks.queryInputs("invitations", options?.input);
          return {
            queryKey: ["invitations"],
            queryFn: () => mocks.listPendingInvitations(),
            retry: false,
          };
        },
      },
    },
  },
}));
vi.mock("@/lib/tanstack-react-query/hydration", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/lib/tanstack-react-query/hydration")
  >()),
  getQueryClient: mocks.getQueryClient,
}));

import { OrganizationDestination } from "@/features/organizations/components/spa/organization-destination";
import { OrganizationRestricted } from "@/features/organizations/components/spa/organization-restricted";
import { createQueryClient } from "@/lib/tanstack-react-query/client";

beforeEach(() => {
  vi.resetAllMocks();
});

function prepareReadyContext() {
  mocks.hasOrganizationMembership.mockResolvedValue(true);
  mocks.getSession.mockResolvedValue({
    session: { activeOrganizationId: "org-a" },
  });
  mocks.listMemberships.mockResolvedValue([
    {
      id: "org-a",
      name: "Alpha",
      role: ORGANIZATION_ROLES.OrganizationOwner,
    },
  ]);
}

it.each([null, "revoked-org"])(
  "redirects direct entry with active Organization %s but no active Membership to recovery",
  async (activeOrganizationId) => {
    mocks.getSession.mockResolvedValue({ session: { activeOrganizationId } });
    mocks.hasOrganizationMembership.mockResolvedValue(false);

    await expect(OrganizationDestination()).rejects.toMatchObject({
      digest: expect.stringContaining(";/de/projects;"),
    });
    expect(mocks.listMemberships).not.toHaveBeenCalled();
    expect(mocks.queryInputs).not.toHaveBeenCalled();
  },
);

it.each([
  { memberships: [] },
  { memberships: [{ id: "org-b", name: "Beta", role: "owner" }] },
])(
  "redirects to recovery when the Membership list no longer includes the active Organization: $memberships",
  async ({ memberships }) => {
    prepareReadyContext();
    mocks.listMemberships.mockResolvedValue(memberships);

    await expect(OrganizationDestination()).rejects.toMatchObject({
      digest: expect.stringContaining(";/de/projects;"),
    });
    expect(mocks.queryInputs).not.toHaveBeenCalled();
  },
);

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

it("renders the workspace before the prefetches settle", async () => {
  prepareReadyContext();
  const settings = Promise.withResolvers<unknown>();
  const members = Promise.withResolvers<unknown>();
  const invitations = Promise.withResolvers<unknown>();
  mocks.getSettings.mockReturnValue(settings.promise);
  mocks.listMembers.mockReturnValue(members.promise);
  mocks.listPendingInvitations.mockReturnValue(invitations.promise);
  const queryClient = createQueryClient();
  mocks.getQueryClient.mockReturnValue(queryClient);

  const pending = OrganizationDestination();
  const outcome = await Promise.race([
    pending,
    new Promise<"blocked">((resolve) => {
      setTimeout(() => resolve("blocked"), 100);
    }),
  ]);
  try {
    expect(outcome).not.toBe("blocked");
    expect(outcome).not.toBeNull();
    if (outcome === "blocked" || outcome === null) return;
    expect(outcome.props.client).toBe(queryClient);
    expect(outcome.props.children.type).toBe(workspace.OrganizationWorkspace);
    expect(outcome.props.children.props).toMatchObject({
      activeOrganizationId: "org-a",
      membershipRole: ORGANIZATION_ROLES.OrganizationOwner,
    });
    expect(mocks.queryInputs).toHaveBeenCalledWith("settings", {
      organizationId: "org-a",
    });
    expect(mocks.queryInputs).toHaveBeenCalledWith("members", {
      organizationId: "org-a",
    });
    expect(mocks.queryInputs).toHaveBeenCalledWith("invitations", {
      organizationId: "org-a",
    });
    expect(
      queryClient
        .getQueryCache()
        .getAll()
        .map((query) => query.state.status),
    ).toEqual(["pending", "pending", "pending"]);
    expect(dehydrate(queryClient).queries).toHaveLength(3);
  } finally {
    settings.resolve({ id: "org-a", name: "Alpha", country: "DE" });
    members.resolve({ members: [] });
    invitations.resolve({ invitations: [] });
    await pending;
  }
});

it("swallows prefetch failures while rendering the workspace", async () => {
  prepareReadyContext();
  mocks.getSettings.mockRejectedValue(new Error("settings unavailable"));
  mocks.listMembers.mockRejectedValue(new Error("members unavailable"));
  mocks.listPendingInvitations.mockRejectedValue(
    new Error("invitations unavailable"),
  );
  const queryClient = createQueryClient();
  mocks.getQueryClient.mockReturnValue(queryClient);
  const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    const result = await OrganizationDestination();
    expect(result?.props.client).toBe(queryClient);
    await vi.waitFor(() => expect(errorLog).toHaveBeenCalledTimes(3));
  } finally {
    errorLog.mockRestore();
  }
});
