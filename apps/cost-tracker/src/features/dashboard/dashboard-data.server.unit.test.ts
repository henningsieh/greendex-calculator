// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";

import { readDashboard } from "@/features/dashboard/dashboard-data.server";
import { createSituationErrors } from "@/lib/orpc/errors";

const mocks = vi.hoisted(() => ({
  requireSession: vi.fn(),
  hosted: vi.fn(),
  partner: vi.fn(),
  review: vi.fn(),
  preflight: vi.fn(),
  access: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock(import("@greendex/i18n/server"), async (original) => ({
  ...(await original()),
  getLocale: async () => "en-GB",
}));
vi.mock("@/lib/session", () => ({ requireSession: mocks.requireSession }));
vi.mock("@/features/projects/spa-access", () => ({
  resolveSpaProjectAccess: mocks.access,
}));
vi.mock("@/lib/orpc/orpc", () => ({
  orpc: {
    projects: { listHosted: mocks.hosted, listPartner: mocks.partner },
    claims: {
      claimQueuePageAccess: mocks.preflight,
      listReviewQueue: mocks.review,
    },
  },
}));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.review.mockResolvedValue({ metrics: { whole: { claimCount: 0 } } });
  mocks.preflight.mockResolvedValue({ allowed: true });
  mocks.access.mockResolvedValue({ hosted: true, partner: true });
});

it("checks the session before starting any Dashboard reads", async () => {
  const redirect = new Error("sign-in redirect");
  mocks.requireSession.mockRejectedValue(redirect);
  await expect(readDashboard()).rejects.toBe(redirect);
  expect(mocks.hosted).not.toHaveBeenCalled();
  expect(mocks.partner).not.toHaveBeenCalled();
  expect(mocks.review).not.toHaveBeenCalled();
});

it.each(["hosted", "partner", "review"] as const)(
  "redirects if the session expires during %s",
  async (read) => {
    mocks[read].mockRejectedValue(createSituationErrors().unauthenticated());
    await expect(readDashboard()).rejects.toMatchObject({
      digest: expect.stringContaining(";/en-GB/login;"),
    });
  },
);

it("preserves unexpected Project failures", async () => {
  const failure = createSituationErrors().internalFailure();
  mocks.hosted.mockRejectedValue(failure);
  await expect(readDashboard()).rejects.toBe(failure);
});

it("uses the authorized queue count without an access preflight", async () => {
  const hosted = { rows: [] };
  mocks.access.mockResolvedValue({ hosted: true, partner: false });
  mocks.hosted.mockResolvedValue(hosted);
  mocks.preflight.mockRejectedValue(new Error("Preflight unavailable"));
  mocks.review.mockResolvedValue({ metrics: { whole: { claimCount: 3 } } });

  await expect(readDashboard()).resolves.toEqual({
    hosted,
    partner: null,
    claimsToReview: 3,
  });
  expect(mocks.preflight).not.toHaveBeenCalled();
  expect(mocks.partner).not.toHaveBeenCalled();
});

it("keeps a measured zero Claim Reviews count when hosted scope is readable", async () => {
  const hosted = { rows: [] };
  mocks.access.mockResolvedValue({ hosted: true, partner: false });
  mocks.hosted.mockResolvedValue(hosted);
  mocks.review.mockResolvedValue({ metrics: { whole: { claimCount: 0 } } });

  await expect(readDashboard()).resolves.toEqual({
    hosted,
    partner: null,
    claimsToReview: 0,
  });
  expect(mocks.review).toHaveBeenCalledTimes(1);
});

it.each([
  ["accessDenied", undefined],
  [
    "internalFailure",
    { code: "INTERNAL_SERVER_ERROR", reason: "INTERNAL_FAILURE" },
  ],
  ["rateLimited", { code: "TOO_MANY_REQUESTS", reason: "RATE_LIMITED" }],
] as const)(
  "keeps both Project scopes when the Claim Review queue returns %s",
  async (reason, expectedLog) => {
    using report = vi.spyOn(console, "error").mockImplementation(() => {});
    const hosted = { metrics: { whole: { projectCount: 37 } } };
    const partner = { metrics: { whole: { projectCount: 42 } } };
    mocks.hosted.mockResolvedValue(hosted);
    mocks.partner.mockResolvedValue(partner);
    mocks.review.mockRejectedValue(createSituationErrors()[reason]());

    await expect(readDashboard()).resolves.toEqual({
      hosted,
      partner,
      claimsToReview: null,
    });
    if (expectedLog) {
      expect(report.mock.calls).toEqual([[expect.any(String), expectedLog]]);
    } else {
      expect(report).not.toHaveBeenCalled();
    }
  },
);

it("starts the Claim Review read only after both Project reads resolve", async () => {
  const hostedRead = Promise.withResolvers<{ rows: [] }>();
  const partnerRead = Promise.withResolvers<{ rows: [] }>();
  const hosted: { rows: [] } = { rows: [] };
  const partner: { rows: [] } = { rows: [] };
  mocks.hosted.mockReturnValue(hostedRead.promise);
  mocks.partner.mockReturnValue(partnerRead.promise);

  const dashboard = readDashboard();
  await vi.waitFor(() => {
    expect(mocks.hosted).toHaveBeenCalledTimes(1);
    expect(mocks.partner).toHaveBeenCalledTimes(1);
  });
  await new Promise((resolve) => setImmediate(resolve));
  expect(mocks.review).not.toHaveBeenCalled();

  hostedRead.resolve(hosted);
  await new Promise((resolve) => setImmediate(resolve));
  expect(mocks.review).not.toHaveBeenCalled();

  partnerRead.resolve(partner);
  await expect(dashboard).resolves.toEqual({
    hosted,
    partner,
    claimsToReview: 0,
  });
  expect(mocks.review).toHaveBeenCalledTimes(1);
});

it("does not start the Claim Review count when a required Project read fails", async () => {
  const failure = createSituationErrors().internalFailure();
  mocks.hosted.mockResolvedValue({ rows: [] });
  mocks.partner.mockRejectedValue(failure);
  await expect(readDashboard()).rejects.toBe(failure);
  expect(mocks.review).not.toHaveBeenCalled();
});

it("preserves an aborted Claim Review queue read", async () => {
  const failure = new DOMException("Request aborted", "AbortError");
  mocks.review.mockRejectedValue(failure);
  await expect(readDashboard()).rejects.toBe(failure);
});

it("maps distinct whole-scope totals from all three reads", async () => {
  const hosted = { metrics: { whole: { projectCount: 37 } } };
  const partner = { metrics: { whole: { projectCount: 42 } } };
  mocks.hosted.mockResolvedValue(hosted);
  mocks.partner.mockResolvedValue(partner);
  mocks.review.mockResolvedValue({ metrics: { whole: { claimCount: 13 } } });

  await expect(readDashboard()).resolves.toEqual({
    hosted,
    partner,
    claimsToReview: 13,
  });
});

it.each([
  { role: "Participant", staff: false },
  { role: "unassigned Project Coordinator", staff: true },
])("does not provide Dashboard data for $role access", async ({ staff }) => {
  mocks.access.mockResolvedValue({ staff, hosted: false, partner: false });

  await expect(readDashboard()).resolves.toBeNull();
  expect(mocks.hosted).not.toHaveBeenCalled();
  expect(mocks.partner).not.toHaveBeenCalled();
  expect(mocks.review).not.toHaveBeenCalled();
});

it("leaves Claim Reviews unread for partner-only staff", async () => {
  mocks.access.mockResolvedValue({ hosted: false, partner: true });
  const partner = { rows: [], metrics: { whole: { projectCount: 0 } } };
  mocks.partner.mockResolvedValue(partner);
  await expect(readDashboard()).resolves.toEqual({
    hosted: null,
    partner,
    claimsToReview: null,
  });
  expect(mocks.hosted).not.toHaveBeenCalled();
  expect(mocks.review).not.toHaveBeenCalled();
  expect(mocks.preflight).not.toHaveBeenCalled();
});
