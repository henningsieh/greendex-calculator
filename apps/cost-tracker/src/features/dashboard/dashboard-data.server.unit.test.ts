// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";

import { readDashboard } from "@/features/dashboard/dashboard-data.server";
import { createSituationErrors } from "@/lib/orpc/errors";

const mocks = vi.hoisted(() => ({
  requireSession: vi.fn(),
  hosted: vi.fn(),
  partner: vi.fn(),
  review: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock(import("@greendex/i18n/server"), async (original) => ({
  ...(await original()),
  getLocale: async () => "en-GB",
}));
vi.mock("@/lib/session", () => ({ requireSession: mocks.requireSession }));
vi.mock("@/lib/orpc/orpc", () => ({
  orpc: {
    projects: { listHosted: mocks.hosted, listPartner: mocks.partner },
    claims: { claimQueuePageAccess: mocks.review },
  },
}));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.review.mockResolvedValue({ allowed: false });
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
