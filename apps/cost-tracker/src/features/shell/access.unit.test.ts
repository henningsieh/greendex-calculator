import {
  costTrackerOrganizationRoles,
  ORGANIZATION_ROLES,
  type OrganizationRole,
} from "@greendex/auth/permissions";
import { APIError } from "better-auth/api";
import { createElement } from "react";
import { renderToReadableStream } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ClaimReviewsPage from "@/app/[locale]/(spa)/app/claim-reviews/page";
import { readDashboard } from "@/features/dashboard/dashboard-data.server";
import { requirePartnersAccess } from "@/features/partnerships/spa-access";
import { resolveSpaProjectAccess } from "@/features/projects/spa-access";
import { resolveDestinationAvailability } from "@/features/shell/access";
import { createSituationErrors } from "@/lib/orpc/errors";
import type { hasCostTrackerPermissions } from "@/lib/orpc/middleware";

const mocks = vi.hoisted(() => ({
  io: vi.fn<() => Promise<void>>(),
  scopes: vi.fn(),
  listHosted: vi.fn(),
  listPartner: vi.fn(),
  hostedRows: vi.fn(),
  claimQueuePageAccess: vi.fn(),
  hasOrganizationMembership: vi.fn(),
  getSession: vi.fn(),
  requireSession: vi.fn(),
  hasPermission: vi.fn(),
  membershipRole: vi.fn(),
  assignedHosted: vi.fn(),
  assignedPartner: vi.fn(),
}));

const organizationId = "acting-organization";
const memberships = new Map<string, OrganizationRole>();
type PermissionRequest = Parameters<typeof hasCostTrackerPermissions>[1];

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ io: mocks.io }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock(import("@greendex/auth/project-coordination"), async (original) => ({
  ...(await original()),
  activeProjectMembershipRole: mocks.membershipRole,
}));
vi.mock("@greendex/i18n/server", async (original) => {
  const { getTranslations } = await import("@/__tests__/i18n");
  return {
    ...(await original<typeof import("@greendex/i18n/server")>()),
    getLocale: async () => "de",
    getTranslations,
  };
});
vi.mock("@greendex/database", () => ({
  db: {
    select: () => ({
      from: () => ({ where: () => ({ limit: mocks.hostedRows }) }),
    }),
  },
}));
vi.mock("@/lib/session", () => ({
  getSession: mocks.getSession,
  hasOrganizationMembership: mocks.hasOrganizationMembership,
  requireSession: mocks.requireSession,
}));
vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      hasPermission: mocks.hasPermission,
      getSession: mocks.getSession,
    },
  },
}));
vi.mock("@/features/projects/procedures/assigned-host-projects", () => ({
  assignedHostProjectIds: mocks.assignedHosted,
}));
vi.mock("@/features/partnerships/procedures/assigned-partnerships", () => ({
  assignedPartnershipIds: mocks.assignedPartner,
}));
vi.mock("@/lib/orpc/orpc", async () => {
  const { createTanstackQueryUtils } = await import("@orpc/tanstack-query");
  const orpc = {
    projects: {
      scopes: mocks.scopes,
      listHosted: mocks.listHosted,
      listPartner: mocks.listPartner,
    },
    claims: { claimQueuePageAccess: mocks.claimQueuePageAccess },
  };
  return { orpc, orpcQuery: createTanstackQueryUtils(orpc) };
});

describe("shell destination availability", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.io.mockResolvedValue(undefined);
    memberships.clear();
    memberships.set(organizationId, ORGANIZATION_ROLES.OrganizationOwner);
    mocks.getSession.mockResolvedValue({
      session: { activeOrganizationId: organizationId },
      user: { id: "acting-user" },
    });
    mocks.membershipRole.mockImplementation(
      (_db: unknown, _userId: string, activeOrganizationId: string) =>
        memberships.get(activeOrganizationId),
    );
    mocks.scopes.mockResolvedValue({ hosted: false, partner: false });
    mocks.hostedRows.mockResolvedValue([]);
    mocks.claimQueuePageAccess.mockResolvedValue({ allowed: false });
    mocks.assignedHosted.mockResolvedValue([]);
    mocks.assignedPartner.mockResolvedValue([]);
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
    [ORGANIZATION_ROLES.OrganizationOwner, true, true, true],
    [ORGANIZATION_ROLES.OrganizationAdmin, true, true, true],
    [ORGANIZATION_ROLES.ProjectCoordinator, false, true, false],
    [ORGANIZATION_ROLES.Participant, false, false, false],
  ] as const)(
    "uses the active %s Membership when no Projects exist",
    async (role, projects, claims, partners) => {
      memberships.set(organizationId, role);

      await expect(resolveDestinationAvailability()).resolves.toMatchObject({
        dashboard: projects,
        projects,
        "claim-reviews": claims,
        partners,
        organization: true,
      });
      await expect(resolveSpaProjectAccess()).resolves.toEqual({
        staff: claims,
        hosted: projects,
        partner: projects,
        canCreate: projects,
      });
    },
  );

  it("treats a typed Project permission denial as unavailable rather than a failed lookup", async () => {
    mocks.hasPermission.mockImplementation(
      ({ body }: { body: { permissions: PermissionRequest } }) => {
        if (body.permissions.project?.includes("read")) {
          throw createSituationErrors().accessDenied();
        }
        return { success: true };
      },
    );

    await expect(readDashboard()).resolves.toBeNull();
    expect(await renderClaimReviews()).toContain(
      'data-testid="claim-reviews-empty"',
    );
  });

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
    { denied: "project", hosted: false },
    { denied: "projectPartnership", hosted: true },
  ] as const)(
    "requires $denied read for organization-wide Partner access",
    async ({ denied, hosted }) => {
      mocks.hasPermission.mockImplementation(
        ({ body }: { body: { permissions: PermissionRequest } }) => ({
          success: !body.permissions[denied]?.includes("read"),
        }),
      );

      await expect(resolveSpaProjectAccess()).resolves.toEqual({
        staff: true,
        hosted,
        partner: false,
        canCreate: true,
      });
    },
  );

  it("shows Claim Reviews' placeholder when the caller can see a hosted Project", async () => {
    mocks.hostedRows.mockResolvedValue([{ id: "hosted-project" }]);

    const html = await renderClaimReviews();
    expect(html).toContain('data-testid="claim-reviews-placeholder"');
    expect(html).not.toContain('data-testid="claim-reviews-empty"');
    expect(mocks.scopes).not.toHaveBeenCalled();
  });

  it("shows Claim Reviews' Empty state when an organization-wide reader has no hosted Projects", async () => {
    const html = await renderClaimReviews();
    expect(html).toContain('data-testid="claim-reviews-empty"');
    expect(html).not.toContain('data-testid="claim-reviews-placeholder"');
    expect(mocks.scopes).not.toHaveBeenCalled();
  });

  it("shows Claim Reviews' Empty state for staff with only Partner assignments", async () => {
    memberships.set(organizationId, ORGANIZATION_ROLES.ProjectCoordinator);
    mocks.assignedPartner.mockResolvedValue(["assignment"]);

    const html = await renderClaimReviews();
    expect(html).toContain('data-testid="claim-reviews-empty"');
    expect(html).not.toContain('data-testid="claim-reviews-placeholder"');
    expect(mocks.hostedRows).not.toHaveBeenCalled();
    expect(mocks.scopes).not.toHaveBeenCalled();
  });

  it("shows Claim Reviews' Empty state for unassigned staff but not for Participants", async () => {
    memberships.set(organizationId, ORGANIZATION_ROLES.ProjectCoordinator);
    expect(await renderClaimReviews()).toContain(
      'data-testid="claim-reviews-empty"',
    );

    memberships.set(organizationId, ORGANIZATION_ROLES.Participant);
    expect(await renderClaimReviews()).not.toContain(
      'data-testid="claim-reviews-empty"',
    );
  });

  it.each(["assignment", "permission"] as const)(
    "exposes an unexpected %s failure to both pages and fails closed in navigation",
    async (lookup) => {
      const failure = createSituationErrors().internalFailure();
      mocks.listPartner.mockResolvedValue({ rows: [] });
      if (lookup === "assignment") {
        memberships.set(organizationId, ORGANIZATION_ROLES.ProjectCoordinator);
        mocks.assignedHosted.mockRejectedValue(failure);
        mocks.assignedPartner.mockResolvedValue(["partner-assignment"]);
      } else {
        mocks.hasPermission.mockImplementation(
          ({ body }: { body: { permissions: PermissionRequest } }) => {
            if (
              body.permissions.project?.includes("read") &&
              !body.permissions.projectPartnership
            )
              throw failure;
            return { success: true };
          },
        );
      }

      await expect.soft(readDashboard()).rejects.toMatchObject({
        code: "INTERNAL_SERVER_ERROR",
      });
      const onError = vi.fn();
      expect
        .soft(await renderClaimReviews(onError))
        .not.toContain('data-testid="claim-reviews-empty"');
      expect(onError).toHaveBeenCalledWith(
        expect.objectContaining({ code: "INTERNAL_SERVER_ERROR" }),
        expect.anything(),
      );
      await expect(resolveDestinationAvailability()).resolves.toMatchObject({
        dashboard: false,
        projects: false,
        "claim-reviews": false,
        organization: true,
      });
    },
  );

  it.each(["assignedHosted", "assignedPartner"] as const)(
    "offers Project destinations for a coordinator with %s",
    async (assignment) => {
      memberships.set(organizationId, ORGANIZATION_ROLES.ProjectCoordinator);
      mocks[assignment].mockResolvedValue(["assignment"]);
      await expect(resolveDestinationAvailability()).resolves.toEqual({
        dashboard: true,
        projects: true,
        "claim-reviews": true,
        partners: false,
        organization: true,
      });
      await expect(resolveSpaProjectAccess()).resolves.toEqual({
        staff: true,
        hosted: assignment === "assignedHosted",
        partner: assignment === "assignedPartner",
        canCreate: false,
      });
      expect(mocks.scopes).not.toHaveBeenCalled();
      expect(mocks.claimQueuePageAccess).not.toHaveBeenCalled();
      expect(mocks.listHosted).not.toHaveBeenCalled();
    },
  );

  it("skips scoped destination checks without a valid active Membership", async () => {
    mocks.hasOrganizationMembership.mockResolvedValue(false);

    await expect(resolveDestinationAvailability()).resolves.toEqual({
      dashboard: false,
      projects: false,
      "claim-reviews": false,
      partners: false,
      organization: false,
    });
    expect(mocks.scopes).not.toHaveBeenCalled();
    expect(mocks.claimQueuePageAccess).not.toHaveBeenCalled();
  });

  it("redirects an expired session instead of treating it as a failed destination lookup", async () => {
    mocks.getSession.mockRejectedValue(createSituationErrors().unauthenticated());
    await expect(resolveDestinationAvailability()).rejects.toMatchObject({
      digest: expect.stringContaining(";/de/login;"),
    });
    expect(console.error).not.toHaveBeenCalled();
  });

  it("redirects when the session expires during a Project permission check", async () => {
    mocks.hasPermission.mockImplementation(
      ({ body }: { body: { permissions: PermissionRequest } }) => {
        if (body.permissions.project?.includes("read"))
          throw createSituationErrors().unauthenticated();
        return { success: true };
      },
    );
    await expect(resolveSpaProjectAccess()).rejects.toMatchObject({
      digest: expect.stringContaining(";/de/login;"),
    });
  });

  it("propagates a Project access validation abort without logging it", async () => {
    const abort = new DOMException("This operation was aborted", "AbortError");

    mocks.io.mockRejectedValueOnce(abort);
    await expect(resolveSpaProjectAccess()).rejects.toBe(abort);
    mocks.io.mockRejectedValueOnce(abort);
    await expect(resolveDestinationAvailability()).rejects.toBe(abort);
    expect(console.error).not.toHaveBeenCalled();
  });

  it("fails closed when the active Membership role cannot be resolved", async () => {
    mocks.membershipRole.mockRejectedValue(
      new Error("Membership role unavailable"),
    );
    mocks.claimQueuePageAccess.mockResolvedValue({ allowed: true });
    await expect(resolveDestinationAvailability()).resolves.toMatchObject({
      projects: false,
      "claim-reviews": false,
      partners: true,
      organization: true,
    });
    expect(mocks.scopes).not.toHaveBeenCalled();
  });
});

async function renderClaimReviews(onError?: (error: unknown) => void) {
  const stream = await renderToReadableStream(createElement(ClaimReviewsPage), {
    onError,
  });
  await stream.allReady;
  return new Response(stream).text();
}
