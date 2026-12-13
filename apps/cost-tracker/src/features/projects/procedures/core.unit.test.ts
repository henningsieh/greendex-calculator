import { ORGANIZATION_ROLES } from "@greendex/auth/permissions";
import { createRouterClient } from "@orpc/server";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ limit: vi.fn(), claimWhere: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      getSession: async () => ({
        user: { id: "coordinator" },
        session: { activeOrganizationId: "partner" },
      }),
      hasPermission: async () => ({ success: false }),
    },
  },
}));
vi.mock("@greendex/database", () => {
  const query = {
    from: () => query,
    innerJoin: () => query,
    leftJoin: () => query,
    where: () =>
      Object.assign(Promise.resolve([{ value: 7 }]), { limit: mocks.limit }),
  };
  return {
    db: {
      select: (columns: Record<string, unknown>) =>
        "status" in columns
          ? { from: () => ({ where: mocks.claimWhere }) }
          : query,
    },
  };
});

import {
  getProject,
  projectPageAccess,
} from "@/features/projects/procedures/core";

const client = createRouterClient(
  { getProject, projectPageAccess },
  { context: async () => ({ headers: new Headers() }) },
);
const input = { projectId: "workshop" };
const assignedAt = new Date("2026-01-01");
const updatedAt = new Date("2026-01-02");
const detail = {
  projectId: input.projectId,
  name: "Workshop",
  startDate: new Date("2026-07-01"),
  endDate: new Date("2026-07-07"),
  location: "Paris",
  country: "FR",
  archived: false,
  statusRank: 0,
  hostingOrganizationId: "host",
  hostingOrganizationName: "Hosting Organization",
  partnershipId: "checked",
  partnershipCreatedAt: assignedAt,
  partnershipUpdatedAt: updatedAt,
};

beforeEach(() => {
  mocks.limit
    .mockReset()
    .mockResolvedValueOnce([{ role: ORGANIZATION_ROLES.ProjectCoordinator }])
    .mockResolvedValueOnce([{ hostId: "host", partnershipId: "checked" }])
    .mockResolvedValueOnce([{ userId: "coordinator" }]);
  mocks.claimWhere.mockReset().mockImplementation((predicate: SQL) => ({
    limit: () =>
      Promise.resolve(
        new PgDialect().sqlToQuery(predicate).params.includes("checked")
          ? [{ status: "submitted" }]
          : [],
      ),
  }));
});

it("returns the checked Project Partnership and its Claim for the assigned Coordinator", async () => {
  mocks.limit.mockResolvedValueOnce([detail]);
  await expect(client.getProject(input)).resolves.toMatchObject({
    id: "workshop",
    relationship: "partner",
    status: "open",
    participantCount: 7,
    partnership: {
      id: "checked",
      claimStatus: "submitted",
      assignedAt,
      updatedAt,
    },
  });
});

it.each([{ partnershipId: "different" }, { hostingOrganizationId: "partner" }])(
  "refuses details when the resolved scope differs from the checked scope: %j",
  async (changes) => {
    mocks.limit.mockResolvedValueOnce([{ ...detail, ...changes }]);
    await expect(client.getProject(input)).rejects.toMatchObject({
      code: "NOT_FOUND",
      data: { reason: "PROJECT_NOT_FOUND" },
    });
    expect(mocks.claimWhere).not.toHaveBeenCalled();
  },
);

it("preserves the Proxy-facing project access response", async () => {
  await expect(client.projectPageAccess(input)).resolves.toEqual({
    allowed: true,
  });
});
