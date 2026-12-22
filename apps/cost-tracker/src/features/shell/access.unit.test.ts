import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getProjectAvailableScopesQueryOptions } from "@/features/projects/list-query-options";
import { resolveDestinationAvailability } from "@/features/shell/access";
import { createSituationErrors } from "@/lib/orpc/errors";
import { createQueryClient } from "@/lib/tanstack-react-query/client";

const mocks = vi.hoisted(() => ({
  scopes: vi.fn(),
  listHosted: vi.fn(),
  claimQueuePageAccess: vi.fn(),
  hasOrganizationMembership: vi.fn(),
  canViewPartnerNetwork: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock(import("@greendex/i18n/server"), async (original) => ({
  ...(await original()),
  getLocale: async () => "de",
}));
vi.mock("@/lib/session", () => ({
  hasOrganizationMembership: mocks.hasOrganizationMembership,
}));
vi.mock("@/features/organizations/access", () => ({
  canViewPartnerNetwork: mocks.canViewPartnerNetwork,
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
    mocks.hasOrganizationMembership.mockResolvedValue(true);
    mocks.canViewPartnerNetwork.mockResolvedValue(true);
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => vi.restoreAllMocks());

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
    expect(mocks.canViewPartnerNetwork).not.toHaveBeenCalled();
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
