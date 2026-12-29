// @vitest-environment node

import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { SEED_USER } from "@greendex/auth/seed-user";
import { db } from "@greendex/database";
import {
  organization,
  projectsTable,
  session,
  user,
} from "@greendex/database/schema";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { RouterClient } from "@orpc/server";
import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { assertExistingHttpTarget } from "#repo/scripts/existing-integration-environment";
import type { Router } from "@/lib/orpc/router";
import {
  findScalarPackageDir,
  SCALAR_STANDALONE_PATH,
  SCALAR_VERSION,
} from "@/lib/scalar-version";

const baseURL = process.env.COST_TRACKER_TEST_BASE_URL ?? "";
const suffix = randomUUID();
let host = "";
let other = "";
const actorEmails = [
  SEED_USER.email,
  "seed-participant@example.org",
  "seed-cost-tracker-partner-owner@example.org",
];
const password = SEED_USER.password;
const sessionIds: string[] = [];
const cookies: string[] = [];
const projectIds: string[] = [];

function fetchWithTimeout(url: string, init: RequestInit = {}) {
  return fetch(url, {
    ...init,
    signal: init.signal ?? AbortSignal.timeout(10_000),
  });
}

async function post(path: string, body: unknown, cookie?: string) {
  return fetchWithTimeout(`${baseURL}/api/openapi/${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: baseURL,
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
}

async function expectError(
  response: Response,
  status: number,
  code: string,
  reason?: string,
) {
  expect(response.status).toBe(status);
  const body = await response.json();
  expect(body).toMatchObject({ code, ...(reason ? { data: { reason } } : {}) });
  expect(body).not.toHaveProperty("status");
  expect(body).not.toHaveProperty("stack");
}

const projectInput = {
  name: `HTTP Project ${suffix}`,
  startDate: "2026-10-01T00:00:00.000Z",
  endDate: "2026-10-03T00:00:00.000Z",
  location: "Berlin",
  country: "DE",
};

describe("Cost Tracker OpenAPI over real HTTP", () => {
  beforeAll(async () => {
    assertExistingHttpTarget(process.env);
    const seededHost = await db.query.organization.findFirst({
      where: eq(organization.slug, "seed-org"),
    });
    const seededOther = await db.query.organization.findFirst({
      where: eq(organization.slug, "seed-partner-org"),
    });
    if (!seededHost || !seededOther)
      throw new Error("Required existing seed Organizations are missing.");
    host = seededHost.id;
    other = seededOther.id;
    // Reachability canary, not a latency assertion: the first reference request
    // pays the dev server's lazy compile, which can exceed a few seconds right
    // after a long procedure block. Keep the fail-fast for an unreachable
    // server, and leave response-time expectations to the assertions below.
    await fetchWithTimeout(`${baseURL}/api/docs`, {
      signal: AbortSignal.timeout(30_000),
    });
    for (const [index, email] of actorEmails.entries()) {
      const actor = await db.query.user.findFirst({
        where: eq(user.email, email),
      });
      if (!actor) throw new Error("Seed HTTP actor missing.");
      const response = await post("authentication/signIn", { email, password });
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ success: true });
      const cookie = response.headers
        .getSetCookie()
        .map((value) => value.split(";")[0])
        .join("; ");
      expect(cookie).toContain("session_token=");
      cookies.push(cookie);
      const identityResponse = await fetchWithTimeout(
        `${baseURL}/api/auth/get-session`,
        {
          headers: { cookie, origin: baseURL },
        },
      );
      expect(identityResponse.status).toBe(200);
      const identity = await identityResponse.json();
      const observed = await db.query.session.findFirst({
        where: eq(session.id, identity.session.id),
      });
      expect(
        Boolean(
          observed &&
          observed.userId === actor.id &&
          identity.user.id === actor.id,
        ),
      ).toBe(true);
      if (!observed)
        throw new Error(
          "HTTP application database consistency could not be established.",
        );
      sessionIds.push(observed.id);
      const selected = await fetchWithTimeout(
        `${baseURL}/api/auth/organization/set-active`,
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: baseURL,
            cookie,
          },
          body: JSON.stringify({ organizationId: index === 2 ? other : host }),
          signal: AbortSignal.timeout(10_000),
        },
      );
      expect(selected.status).toBe(200);
    }
  }, 30000);

  afterAll(async () => {
    let cleanupFailed = false;
    for (const cookie of cookies) {
      try {
        const response = await fetchWithTimeout(`${baseURL}/api/auth/sign-out`, {
          method: "POST",
          headers: {
            cookie,
            origin: baseURL,
            "content-type": "application/json",
          },
          body: "{}",
        });
        if (!response.ok) cleanupFailed = true;
      } catch {
        cleanupFailed = true;
      }
    }
    try {
      if (projectIds.length)
        await db
          .delete(projectsTable)
          .where(inArray(projectsTable.id, projectIds));
    } finally {
      if (sessionIds.length)
        await db.delete(session).where(inArray(session.id, sessionIds));
    }
    if (cleanupFailed) throw new Error("HTTP fixture session cleanup failed.");
  }, 45_000);

  it("serves docs, vendored Scalar asset, and spec publicly without a session", async () => {
    for (const path of ["/api/docs", "/api/openapi-spec"]) {
      expect((await fetchWithTimeout(`${baseURL}${path}`)).status).toBe(200);
      expect(
        (
          await fetchWithTimeout(`${baseURL}${path}`, {
            headers: { cookie: "better-auth.session_token=invalid" },
          })
        ).status,
      ).toBe(200);
    }
    const docs = await fetchWithTimeout(`${baseURL}/api/docs`);
    expect(docs.status).toBe(200);
    const html = await docs.text();
    expect(html).toContain(`src="${SCALAR_STANDALONE_PATH}"`);
    for (const banned of ["@latest", "jsdelivr", "unpkg", "cdn"]) {
      expect(html).not.toContain(banned);
    }
    const scalarPkgPath = join(
      findScalarPackageDir(import.meta.url),
      "package.json",
    );
    expect(
      (JSON.parse(readFileSync(scalarPkgPath, "utf8")) as { version: string })
        .version,
    ).toBe(SCALAR_VERSION);
    const standalone = await fetchWithTimeout(
      `${baseURL}${SCALAR_STANDALONE_PATH}`,
    );
    expect(standalone.status).toBe(200);
    expect(standalone.headers.get("content-type")).toContain("javascript");
    expect(standalone.headers.get("cache-control")).toContain("immutable");
    expect(await standalone.text()).toContain("createApiReference");
    const response = await fetchWithTimeout(`${baseURL}/api/openapi-spec`);
    expect(response.status).toBe(200);
    const spec = await response.json();
    expect(typeof spec.openapi).toBe("string");
    expect(new URL(spec.servers[0].url).origin).toBe(new URL(baseURL).origin);
    const createProjectInput =
      spec.paths["/projects/create"]?.post?.requestBody?.content?.[
        "application/json"
      ]?.schema;
    expect(createProjectInput?.properties?.expectedOrganizationId).toMatchObject({
      type: "string",
    });
    expect(createProjectInput?.properties?.operationId).toMatchObject({
      type: "string",
      format: "uuid",
    });
    expect(createProjectInput?.required).not.toContain("expectedOrganizationId");
    expect(createProjectInput?.required).not.toContain("operationId");
    for (const procedure of [
      "getSettings",
      "updateSettings",
      "listMembers",
      "listPendingInvitations",
      "inviteMember",
      "cancelInvitation",
    ]) {
      expect(
        spec.paths[`/organizations/${procedure}`]?.post?.requestBody?.content?.[
          "application/json"
        ]?.schema?.required,
      ).toContain("organizationId");
    }
  });

  it("preserves authentication and safe credential errors", async () => {
    await expectError(
      await post("organizations/getSettings", { organizationId: host }),
      401,
      "UNAUTHORIZED",
      "SESSION_REQUIRED",
    );
    await expectError(
      await post("authentication/signIn", {
        email: actorEmails[0],
        password: "incorrect-password",
      }),
      401,
      "UNAUTHORIZED",
      "INVALID_CREDENTIALS",
    );
  });

  it("preserves permissions and the active tenant", async () => {
    const storedSettings = () =>
      db.query.organization.findFirst({
        columns: { name: true, country: true, slug: true },
        where: eq(organization.id, host),
      });
    const before = await storedSettings();
    const response = await post(
      "organizations/getSettings",
      { organizationId: host },
      cookies[0],
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ id: host, country: "DE" });
    await expectError(
      await post(
        "organizations/updateSettings",
        { organizationId: host, name: "Changed", country: "FR" },
        cookies[1],
      ),
      403,
      "FORBIDDEN",
    );
    expect(await storedSettings()).toEqual(before);
    await expectError(
      await post(
        "organizations/updateSettings",
        { organizationId: other, name: "Changed", country: "FR" },
        cookies[0],
      ),
      409,
      "CONFLICT",
      "ORGANIZATION_CHANGED",
    );
    expect(await storedSettings()).toEqual(before);
    const outsider = await post(
      "organizations/getSettings",
      { organizationId: other },
      cookies[2],
    );
    expect(outsider.status).toBe(200);
    expect(await outsider.json()).toMatchObject({ id: other, country: "FR" });
    expect(before).toMatchObject({ country: "DE" });
  });

  it("coerces ISO dates on create and list but retains domain validation and tenant isolation", async () => {
    await expectError(
      await post(
        "projects/create",
        { ...projectInput, expectedOrganizationId: other },
        cookies[0],
      ),
      409,
      "CONFLICT",
      "ORGANIZATION_CHANGED",
    );
    const created = await post("projects/create", projectInput, cookies[0]);
    expect(created.status).toBe(200);
    const createdBody = await created.json();
    expect(createdBody).toEqual({ id: expect.any(String) });
    const { id } = createdBody;
    projectIds.push(id);
    expect(
      Boolean(
        await db.query.projectsTable.findFirst({
          where: eq(projectsTable.id, id),
        }),
      ),
    ).toBe(true);
    const listing = await post(
      "projects/listHosted",
      {
        pageSize: 25,
        dateFrom: projectInput.startDate,
        dateTo: projectInput.endDate,
      },
      cookies[0],
    );
    expect(listing.status).toBe(200);
    expect((await listing.json()).rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id, startDate: projectInput.startDate }),
      ]),
    );
    const outsider = await post(
      "projects/listHosted",
      { pageSize: 25 },
      cookies[2],
    );
    expect(outsider.status).toBe(200);
    expect((await outsider.json()).rows).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ id })]),
    );
    await expectError(
      await post("projects/get", { projectId: id }, cookies[2]),
      404,
      "NOT_FOUND",
      "PROJECT_NOT_FOUND",
    );
    await expectError(
      await post(
        "projects/create",
        { ...projectInput, startDate: "not-a-date" },
        cookies[0],
      ),
      400,
      "BAD_REQUEST",
    );
    await expectError(
      await post(
        "projects/create",
        { ...projectInput, endDate: "2026-09-01T00:00:00.000Z" },
        cookies[0],
      ),
      400,
      "BAD_REQUEST",
    );
    await expectError(
      await post(
        "projects/listHosted",
        { pageSize: 25, dateFrom: "not-a-date" },
        cookies[0],
      ),
      400,
      "BAD_REQUEST",
    );
  });

  it("validates and replays the optional Project creation operation", async () => {
    const operationId = randomUUID();
    const request = {
      ...projectInput,
      name: `HTTP Idempotent Project ${suffix}`,
      expectedOrganizationId: host,
      operationId,
    };
    await expectError(
      await post("projects/create", { ...projectInput, operationId }, cookies[0]),
      400,
      "BAD_REQUEST",
    );
    await expectError(
      await post(
        "projects/create",
        { ...request, operationId: "not-a-uuid" },
        cookies[0],
      ),
      400,
      "BAD_REQUEST",
    );

    const created = await post("projects/create", request, cookies[0]);
    expect(created.status).toBe(200);
    const createdBody = await created.json();
    expect(createdBody).toEqual({ id: expect.any(String) });
    projectIds.push(createdBody.id);
    const replay = await post("projects/create", request, cookies[0]);
    expect(replay.status).toBe(200);
    expect(await replay.json()).toEqual(createdBody);
    await expectError(
      await post(
        "projects/create",
        { ...request, location: "Hamburg" },
        cookies[0],
      ),
      409,
      "CONFLICT",
      "PROJECT_CREATION_CONFLICT",
    );
    expect(
      await db
        .select({ id: projectsTable.id })
        .from(projectsTable)
        .where(eq(projectsTable.creationOperationId, operationId)),
    ).toEqual([createdBody]);
  });

  it("keeps the RPC wire transport's session, permissions and error contract unchanged", async () => {
    const rpc = (cookie?: string): RouterClient<Router> =>
      createORPCClient(
        new RPCLink({
          origin: baseURL,
          url: "/api/rpc",
          fetch: fetchWithTimeout,
          headers: { ...(cookie ? { cookie } : {}), origin: baseURL },
        }),
      );
    await expect(
      rpc().organizations.getSettings({ organizationId: host }),
    ).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      data: { reason: "SESSION_REQUIRED" },
    });
    await expect(
      rpc(cookies[0]).organizations.getSettings({ organizationId: host }),
    ).resolves.toMatchObject({ id: host });
    await expect(
      rpc(cookies[1]).organizations.updateSettings({
        organizationId: host,
        name: "Changed",
        country: "FR",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      rpc(cookies[2]).organizations.getSettings({ organizationId: other }),
    ).resolves.toMatchObject({ id: other });
  });

  it("rejects invalid JSON and schema inputs without exposing internal errors", async () => {
    const storedSettings = () =>
      db.query.organization.findFirst({
        columns: { name: true, country: true, slug: true },
        where: eq(organization.id, host),
      });
    const before = await storedSettings();
    expect(before).toMatchObject({ country: "DE" });
    for (const input of [
      { organizationId: host, name: "Changed", country: "XX" },
      { organizationId: host, name: "  ", country: "FR" },
    ]) {
      await expectError(
        await post("organizations/updateSettings", input, cookies[0]),
        400,
        "BAD_REQUEST",
      );
      expect(await storedSettings()).toEqual(before);
    }
    const response = await fetchWithTimeout(
      `${baseURL}/api/openapi/projects/create`,
      {
        method: "POST",
        headers: { "content-type": "application/json", cookie: cookies[0]! },
        body: "{",
      },
    );
    await expectError(response, 400, "BAD_REQUEST");
    expect((await post("does-not-exist", {}, cookies[0])).status).toBe(404);
  });
});
