import { ORPCError } from "@orpc/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const client = vi.hoisted(() => ({
  authentication: { onboardingNextStep: vi.fn() },
  participations: { hostedReportAccess: vi.fn(), workspaceAccess: vi.fn() },
  organizationPageAccess: vi.fn(),
  claimQueuePageAccess: vi.fn(),
  partnershipListPageAccess: vi.fn(),
  projectPageAccess: vi.fn(),
  partnershipPageAccess: vi.fn(),
}));

vi.mock("@orpc/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@orpc/server")>()),
  createRouterClient: () => client,
}));
vi.mock("@/lib/orpc/page-access-router", () => ({ pageAccessRouter: {} }));

import { isProtectedPageDenied } from "./protected-page-access";

describe("protected page access", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    client.authentication.onboardingNextStep.mockResolvedValue({
      nextStep: "continue",
    });
    client.participations.hostedReportAccess.mockResolvedValue({ allowed: true });
    client.participations.workspaceAccess.mockResolvedValue({ allowed: true });
    client.partnershipPageAccess.mockResolvedValue({ allowed: true });
  });

  it("distinguishes a refusal from an absent project and a load failure", async () => {
    const path = "/projects/project/participants";
    client.participations.hostedReportAccess.mockRejectedValueOnce(
      new ORPCError("FORBIDDEN"),
    );
    expect(await isProtectedPageDenied(path, new Headers())).toBe(true);
    client.participations.hostedReportAccess.mockRejectedValueOnce(
      new ORPCError("NOT_FOUND"),
    );
    expect(await isProtectedPageDenied(path, new Headers())).toBe(false);
    client.participations.hostedReportAccess.mockRejectedValueOnce(
      new Error("database unavailable"),
    );
    expect(await isProtectedPageDenied(path, new Headers())).toBe(false);
    expect(await isProtectedPageDenied(path, new Headers())).toBe(false);
  });

  it("checks only the canonical project page and preserves missing projects", async () => {
    client.projectPageAccess.mockRejectedValueOnce(new ORPCError("FORBIDDEN"));
    expect(await isProtectedPageDenied("/projects/p%20one", new Headers())).toBe(
      true,
    );
    expect(client.projectPageAccess).toHaveBeenCalledWith({ projectId: "p one" });
    client.projectPageAccess.mockRejectedValueOnce(new ORPCError("NOT_FOUND"));
    expect(await isProtectedPageDenied("/projects/missing/", new Headers())).toBe(
      false,
    );
    client.projectPageAccess.mockRejectedValue(new ORPCError("FORBIDDEN"));
    expect(await isProtectedPageDenied("/projects/p/other", new Headers())).toBe(
      false,
    );
  });

  it("checks only current participation workspace routes", async () => {
    client.participations.workspaceAccess.mockRejectedValue(
      new ORPCError("FORBIDDEN"),
    );
    expect(
      await isProtectedPageDenied(
        "/partnerships/p/participations",
        new Headers(),
      ),
    ).toBe(true);
    expect(
      await isProtectedPageDenied(
        "/partnerships/p/participations/x",
        new Headers(),
      ),
    ).toBe(true);
    expect(
      await isProtectedPageDenied(
        "/partnerships/p/participants/x",
        new Headers(),
      ),
    ).toBe(false);
  });

  it("preserves onboarding and organization recovery", async () => {
    client.authentication.onboardingNextStep.mockResolvedValueOnce({
      nextStep: "selectOrganization",
    });
    expect(
      await isProtectedPageDenied("/projects/p/participants", new Headers()),
    ).toBe(false);
    client.participations.hostedReportAccess.mockRejectedValueOnce(
      new ORPCError("BAD_REQUEST", {
        data: { reason: "ACTIVE_ORGANIZATION_REQUIRED" },
      }),
    );
    expect(
      await isProtectedPageDenied("/projects/p/participants", new Headers()),
    ).toBe(false);
  });

  it.each([
    ["", false],
    ["/claim", false],
    ["/claim/review", true],
  ] as const)(
    "distinguishes denied and missing partnership pages for %s",
    async (suffix, review) => {
      const path = `/partnerships/p${suffix}`;
      client.partnershipPageAccess.mockRejectedValueOnce(
        new ORPCError("FORBIDDEN"),
      );
      expect(await isProtectedPageDenied(path, new Headers())).toBe(true);
      expect(client.partnershipPageAccess).toHaveBeenCalledWith({
        partnershipId: "p",
        review,
      });
      client.partnershipPageAccess.mockRejectedValueOnce(
        new ORPCError("NOT_FOUND"),
      );
      expect(await isProtectedPageDenied(path, new Headers())).toBe(false);
    },
  );

  it.each(["/organization", "/organization/team"])(
    "checks management access for %s",
    async (path) => {
      client.organizationPageAccess.mockRejectedValueOnce(
        new ORPCError("FORBIDDEN"),
      );
      expect(await isProtectedPageDenied(path, new Headers())).toBe(true);
    },
  );

  it.each([
    ["/claims", "claimQueuePageAccess"],
    ["/partner-organizations/", "partnershipListPageAccess"],
  ] as const)("checks listing access for %s", async (path, method) => {
    client[method].mockRejectedValueOnce(new ORPCError("FORBIDDEN"));
    expect(await isProtectedPageDenied(path, new Headers())).toBe(true);
    client[method].mockResolvedValueOnce({ allowed: true });
    expect(await isProtectedPageDenied(path, new Headers())).toBe(false);
    expect(
      await isProtectedPageDenied(
        `${path.replace(/\/$/, "")}/other`,
        new Headers(),
      ),
    ).toBe(false);
  });
});
