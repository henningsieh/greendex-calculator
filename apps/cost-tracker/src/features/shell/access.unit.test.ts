import {
  costTrackerOrganizationRoles,
  ORGANIZATION_ROLES,
  type OrganizationRole,
} from "@greendex/auth/permissions";
import { APIError } from "better-auth/api";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { requirePartnersAccess } from "@/features/partnerships/spa-access";
import { getProjectAvailableScopesQueryOptions } from "@/features/projects/list-query-options";
import { resolveDestinationAvailability } from "@/features/shell/access";
import { createSituationErrors } from "@/lib/orpc/errors";
import { createQueryClient } from "@/lib/tanstack-react-query/client";

const mocks = vi.hoisted(() => ({
  scopes: vi.fn(),
  listHosted: vi.fn(),
  claimQueuePageAccess: vi.fn(),
  hasOrganizationMembership: vi.fn(),
  getSession: vi.fn(),
  hasPermission: vi.fn(),
}));

const organizationId = "acting-organization";
const memberships = new Map<string, OrganizationRole>();
type PermissionRequest = Parameters<
  (typeof costTrackerOrganizationRoles)[OrganizationRole]["authorize"]
>[0];

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock(import("@greendex/i18n/server"), async (original) => ({
  ...(await original()),
  getLocale: async () => "de",
}));
vi.mock("@/lib/session", () => ({
  getSession: mocks.getSession,
  hasOrganizationMembership: mocks.hasOrganizationMembership,
}));
vi.mock("@/lib/auth", () => ({
  auth: { api: { hasPermission: mocks.hasPermission } },
}));
vi.mock("@/lib/orpc/orpc", async () => {
  const { createTanstackQueryUtils } = await import("@orpc/tanstack-query");
  const orpc = {
    projects: { scopes: mocks.scopes, listHosted: mocks.listHosted },
    claims: { claimQueuePageAccess: mocks.claimQueuePageAccess },
  };
  return { orpc, orpcQuery: createTanstackQueryUtils(orpc) };
});

describe("shell destination availability", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    memberships.clear();
    memberships.set(organizationId, ORGANIZATION_ROLES.OrganizationOwner);
    mocks.getSession.mockResolvedValue({
      session: { activeOrganizationId: organizationId },
    });
    mocks.hasPermission.mockImplementation(
      ({
        body,
      }: {
        body: { organizationId: string; permissions: PermissionRequest };
      }) => {
        const role = memberships.get(body.organizationId);
        if (!role)
          throw APIError.from("UNAUTHORIZED", {
            code: "USER_IS_NOT_A_MEMBER_OF_THE_ORGANIZATION",
            message: "No Membership",
          });
        return costTrackerOrganizationRoles[role].authorize(body.permissions);
      },
    );
    mocks.hasOrganizationMembership.mockResolvedValue(true);
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => vi.restoreAllMocks());

  it.each([
    [ORGANIZATION_ROLES.OrganizationOwner, true],
    [ORGANIZATION_ROLES.OrganizationAdmin, true],
    [ORGANIZATION_ROLES.ProjectCoordinator, false],
    [ORGANIZATION_ROLES.Participant, false],
  ] as const)(
    "keeps Projects available for %s and sets Partners visibility to %s",
    async (role, partners) => {
      memberships.set(organizationId, role);
      mocks.scopes.mockResolvedValue({ hosted: true, partner: false });
      mocks.claimQueuePageAccess.mockResolvedValue({ allowed: false });

      await expect(
        resolveDestinationAvailability(createQueryClient()),
      ).resolves.toMatchObject({ projects: true, partners });
    },
  );

  it("uses the current active Membership for direct Partners access", async () => {
    const refusal = { code: "FORBIDDEN", data: { reason: "ACCESS_DENIED" } };
    const coordinatorOrganizationId = "assigned-coordinator-organization";
    memberships.set(
      coordinatorOrganizationId,
      ORGANIZATION_ROLES.ProjectCoordinator,
    );
    await expect(requirePartnersAccess()).resolves.toBe(organizationId);

    mocks.getSession.mockResolvedValue({
      session: { activeOrganizationId: coordinatorOrganizationId },
    });
    await expect(requirePartnersAccess()).rejects.toMatchObject(refusal);

    memberships.set(
      coordinatorOrganizationId,
      ORGANIZATION_ROLES.OrganizationAdmin,
    );
    await expect(requirePartnersAccess()).resolves.toBe(
      coordinatorOrganizationId,
    );

    memberships.delete(coordinatorOrganizationId);
    await expect(requirePartnersAccess()).rejects.toMatchObject(refusal);
    mocks.getSession.mockResolvedValue({
      session: { activeOrganizationId: null },
    });
    await expect(requirePartnersAccess()).rejects.toMatchObject(refusal);
    mocks.getSession.mockResolvedValue(null);
    await expect(requirePartnersAccess()).rejects.toMatchObject(refusal);
  });

  it.each([
    { hosted: true, partner: false, allowed: true, claims: true },
    { hosted: true, partner: false, allowed: false, claims: false },
    { hosted: false, partner: true, allowed: true, claims: false },
    { hosted: false, partner: false, allowed: true, claims: false },
  ])(
    "uses hosted=$hosted, partner=$partner and allowed=$allowed",
    async ({ hosted, partner, allowed, claims }) => {
      const scopes = { hosted, partner };
      mocks.scopes.mockResolvedValue(scopes);
      if (allowed) {
        mocks.claimQueuePageAccess.mockResolvedValue({ allowed: true });
      } else {
        mocks.claimQueuePageAccess.mockRejectedValue(new Error("Access denied"));
      }
      const client = createQueryClient();

      await expect(resolveDestinationAvailability(client)).resolves.toEqual({
        dashboard: hosted || partner,
        projects: hosted || partner,
        claims,
        partners: true,
        organization: true,
      });
      expect(mocks.scopes).toHaveBeenCalledTimes(1);
      expect(mocks.claimQueuePageAccess).toHaveBeenCalledOnce();
      expect(mocks.listHosted).not.toHaveBeenCalled();
      expect(
        client.getQueryData(getProjectAvailableScopesQueryOptions().queryKey),
      ).toEqual(scopes);
    },
  );

  it("skips scoped destination checks without a valid active Membership", async () => {
    mocks.hasOrganizationMembership.mockResolvedValue(false);

    await expect(
      resolveDestinationAvailability(createQueryClient()),
    ).resolves.toEqual({
      dashboard: false,
      projects: false,
      claims: false,
      partners: false,
      organization: false,
    });
    expect(mocks.scopes).not.toHaveBeenCalled();
    expect(mocks.claimQueuePageAccess).not.toHaveBeenCalled();
  });

  it("redirects an expired session instead of treating it as a failed destination lookup", async () => {
    mocks.claimQueuePageAccess.mockResolvedValue({ allowed: false });
    mocks.scopes.mockRejectedValue(createSituationErrors().unauthenticated());
    await expect(
      resolveDestinationAvailability(createQueryClient()),
    ).rejects.toMatchObject({
      digest: expect.stringContaining(";/de/login;"),
    });
    expect(console.error).not.toHaveBeenCalled();
  });

  it("fails closed without caching a failed scopes lookup", async () => {
    mocks.scopes.mockRejectedValue(new Error("Scopes unavailable"));
    mocks.claimQueuePageAccess.mockResolvedValue({ allowed: true });
    const client = createQueryClient();

    await expect(resolveDestinationAvailability(client)).resolves.toMatchObject({
      projects: false,
      claims: false,
    });
    expect(
      client.getQueryData(getProjectAvailableScopesQueryOptions().queryKey),
    ).toBeUndefined();
  });
});
