// @vitest-environment node
import type { EUCountryCode } from "@greendex/config/eu-countries";
import { OpenAPIHandler } from "@orpc/openapi/fetch";
import { createRouterClient } from "@orpc/server";
import { APIError } from "better-auth/api";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  getFullOrganization: vi.fn(),
  updateOrganization: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ auth: { api: mocks } }));

import {
  getSettings,
  updateSettings,
} from "@/features/organizations/procedures/settings";
import type { OrganizationSettingsValues } from "@/features/organizations/types";

const procedures = { getSettings, updateSettings };
const client = createRouterClient(procedures, {
  context: { headers: new Headers({ cookie: "request-cookie" }) },
});
const openapi = new OpenAPIHandler({ organizations: procedures });

async function postSettings(input: unknown) {
  const request = new Request("http://localhost/organizations/updateSettings", {
    method: "POST",
    headers: { "content-type": "application/json", cookie: "request-cookie" },
    body: JSON.stringify(input),
  });
  const result = await openapi.handle(request, {
    context: { headers: request.headers },
  });
  if (!result.matched) throw new Error("Update route not matched");
  return result.response;
}

const initialCountry: EUCountryCode = "DE";
const initial = {
  id: "active-org",
  name: "Organization",
  country: initialCountry,
};
const other = {
  id: "other-org",
  name: "Other organization",
  country: initialCountry,
};

let organizations: Map<string, OrganizationSettingsValues & { id: string }>;

beforeEach(() => {
  vi.resetAllMocks();
  organizations = new Map([
    [initial.id, initial],
    [other.id, other],
  ]);
  mocks.getSession.mockResolvedValue({
    session: { activeOrganizationId: initial.id },
    user: { id: "owner-id" },
  });
  mocks.getFullOrganization.mockImplementation(
    async ({ query }: { query: { organizationId: string } }) =>
      organizations.get(query.organizationId),
  );
  mocks.updateOrganization.mockImplementation(
    async ({
      body,
    }: {
      body: { organizationId: string; data: OrganizationSettingsValues };
    }) => {
      const current = organizations.get(body.organizationId);
      if (!current) throw new Error("Unknown organization");
      const updated = { ...current, ...body.data };
      organizations.set(current.id, updated);
      return updated;
    },
  );
});

describe("active Organization settings", () => {
  const cases: { scenario: string; name: string; country: EUCountryCode }[] = [
    { scenario: "name only", name: "Renamed", country: "DE" },
    { scenario: "country only", name: "Organization", country: "FR" },
    { scenario: "both", name: "Renamed", country: "FR" },
    { scenario: "minimum length", name: "AB", country: "FR" },
    { scenario: "maximum length", name: "A".repeat(100), country: "FR" },
  ];

  it.each(cases)(
    "persists $scenario for the active Organization only",
    async ({ name, country }) => {
      expect(await client.getSettings({ organizationId: initial.id })).toEqual(
        initial,
      );
      const response = await postSettings({
        name: `  ${name}  `,
        country,
        organizationId: initial.id,
        slug: "not-an-editable-field",
      });
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        success: true,
        organizationId: initial.id,
      });
      expect(await client.getSettings({ organizationId: initial.id })).toEqual({
        id: initial.id,
        name,
        country,
      });
      expect(organizations.get(initial.id)).toEqual({
        id: initial.id,
        name,
        country,
      });
      expect(organizations.get(other.id)).toEqual(other);
    },
  );

  it.each([
    { name: "  ", country: "FR" },
    { name: " A ", country: "FR" },
    { name: "A".repeat(101), country: "FR" },
    { name: "Renamed", country: "US" },
  ])(
    "rejects invalid input without changing either setting: %j",
    async (input) => {
      const response = await postSettings({
        ...input,
        organizationId: initial.id,
      });
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ code: "BAD_REQUEST" });
      expect(await client.getSettings({ organizationId: initial.id })).toEqual(
        initial,
      );
    },
  );

  it("requires an active Organization", async () => {
    mocks.getSession.mockResolvedValueOnce({
      session: {},
      user: { id: "owner-id" },
    });
    await expect(
      client.updateSettings({
        organizationId: initial.id,
        name: "Renamed",
        country: "FR",
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      data: { reason: "ACTIVE_ORGANIZATION_REQUIRED" },
    });
    expect(await client.getSettings({ organizationId: initial.id })).toEqual(
      initial,
    );
  });

  it("requires the displayed Organization identifier", async () => {
    const response = await postSettings({ name: "Renamed", country: "FR" });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      code: "BAD_REQUEST",
      data: { reason: "INVALID_INPUT" },
    });
    expect(mocks.updateOrganization).not.toHaveBeenCalled();
    expect(await client.getSettings({ organizationId: initial.id })).toEqual(
      initial,
    );
  });

  it("requires the displayed Organization identifier on reads", async () => {
    await expect(client.getSettings({} as never)).rejects.toMatchObject({
      code: "BAD_REQUEST",
      data: { reason: "INVALID_INPUT" },
    });
    expect(mocks.getFullOrganization).not.toHaveBeenCalled();
  });

  it("rejects reading settings for another Organization", async () => {
    await expect(
      client.getSettings({ organizationId: other.id }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "The active Organization changed. Reload the page and try again.",
      data: { reason: "ORGANIZATION_CHANGED" },
    });
    expect(mocks.getFullOrganization).not.toHaveBeenCalled();
  });

  it("rejects a settings write for another Organization before writing", async () => {
    await expect(
      client.updateSettings({
        organizationId: other.id,
        name: "Renamed",
        country: "FR",
      }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "The active Organization changed. Reload the page and try again.",
      data: { reason: "ORGANIZATION_CHANGED" },
    });
    const response = await postSettings({
      organizationId: other.id,
      name: "Renamed",
      country: "FR",
    });
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      code: "CONFLICT",
      data: { reason: "ORGANIZATION_CHANGED" },
    });
    expect(mocks.updateOrganization).not.toHaveBeenCalled();
    expect(await client.getSettings({ organizationId: initial.id })).toEqual(
      initial,
    );
    expect(organizations.get(other.id)).toEqual(other);
  });

  it("preserves both settings when Better Auth refuses the update", async () => {
    mocks.updateOrganization.mockRejectedValueOnce(
      new APIError("FORBIDDEN", { message: "Not permitted" }),
    );
    const response = await postSettings({
      organizationId: initial.id,
      name: "Renamed",
      country: "FR",
    });
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: "FORBIDDEN" });
    expect(await client.getSettings({ organizationId: initial.id })).toEqual(
      initial,
    );
  });
});
