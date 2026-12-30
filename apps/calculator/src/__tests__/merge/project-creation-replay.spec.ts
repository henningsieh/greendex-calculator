import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";

import { ORGANIZATION_ROLES } from "@greendex/auth/permissions";
import { db } from "@greendex/database";
import {
  account,
  hostProjectAssignmentsTable,
  member,
  organization,
  projectsTable,
  user,
} from "@greendex/database/schema";
import {
  expect,
  test,
  type APIResponse,
  type BrowserContext,
} from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";

const costTrackerEnv = parseEnv(
  readFileSync(new URL("../../../../cost-tracker/.env", import.meta.url), "utf8"),
);
const host = randomUUID();
const actor = {
  id: randomUUID(),
  email: `${randomUUID()}@example.invalid`,
  password: randomUUID(),
};
type DateMetadata = ["date", ...string[]];
const dateMetadata: DateMetadata[] = [
  ["date", "startDate"],
  ["date", "endDate"],
];
const createdProjectResponse = z.object({
  json: z.object({ id: z.string() }),
});
const updatedProjectResponse = z.object({
  json: z.object({
    project: z.object({ name: z.string() }).catchall(z.unknown()),
  }),
});

function loopback(value?: string) {
  if (!value) throw new Error("Both local application URLs must be configured");
  const url = new URL(value);
  if (!["localhost", "127.0.0.1"].includes(url.hostname))
    throw new Error("This proof runs on loopback only");
  return url.origin;
}

async function signIn(context: BrowserContext, origin: string) {
  const response = await context.request.post(
    `${origin}/api/auth/sign-in/email`,
    {
      headers: { origin },
      data: { email: actor.email, password: actor.password },
    },
  );
  expect(response.status()).toBe(200);
}

async function activateHost(context: BrowserContext, origin: string) {
  const response = await context.request.post(
    `${origin}/api/auth/organization/set-active`,
    {
      headers: { origin },
      data: { organizationId: host },
    },
  );
  expect(response.status()).toBe(200);
}

function rpc(
  context: BrowserContext,
  origin: string,
  path: string,
  json: unknown,
  meta: DateMetadata[] = dateMetadata,
): Promise<APIResponse> {
  return context.request.post(`${origin}/api/rpc/${path}`, {
    headers: { origin },
    data: { json, meta },
  });
}

test.beforeAll(async () => {
  await db.insert(organization).values({
    id: host,
    slug: host,
    name: `Project replay ${host}`,
    country: "DE",
    createdAt: new Date(),
  });
  await db.insert(user).values({
    id: actor.id,
    email: actor.email,
    name: "Project replay actor",
    emailVerified: true,
  });
  await db.insert(account).values({
    id: randomUUID(),
    userId: actor.id,
    accountId: actor.id,
    providerId: "credential",
    password: await hashPassword(actor.password),
  });
  await db.insert(member).values({
    id: randomUUID(),
    userId: actor.id,
    organizationId: host,
    role: ORGANIZATION_ROLES.OrganizationOwner,
    createdAt: new Date(),
  });
});

test.afterAll(async () => {
  await db.delete(projectsTable).where(eq(projectsTable.organizationId, host));
  await db.delete(organization).where(eq(organization.id, host));
  await db.delete(user).where(eq(user.id, actor.id));
});

test("Calculator edits preserve the original Cost Tracker creation receipt", async ({
  browser,
  baseURL,
}) => {
  const cost = loopback(
    process.env.COST_TRACKER_E2E_BASE_URL ?? costTrackerEnv.NEXT_PUBLIC_BASE_URL,
  );
  const calculator = loopback(baseURL);
  const costContext = await browser.newContext();
  const calculatorContext = await browser.newContext();
  const operationId = randomUUID();
  const original = {
    name: `Cross-app replay ${operationId}`,
    startDate: "2027-04-01T00:00:00.000Z",
    endDate: "2027-04-03T00:00:00.000Z",
    location: "Berlin",
    country: "DE",
    welcomeMessage: "Original welcome",
  };
  const request = {
    ...original,
    expectedOrganizationId: host,
    operationId,
  };

  try {
    await signIn(costContext, cost);
    await activateHost(costContext, cost);
    await signIn(calculatorContext, calculator);
    await activateHost(calculatorContext, calculator);

    const created = await rpc(costContext, cost, "projects/create", request);
    expect(created.status()).toBe(200);
    const createdBody = createdProjectResponse.parse(await created.json());

    const updated = await rpc(
      calculatorContext,
      calculator,
      "projects/update",
      {
        id: createdBody.json.id,
        data: {
          ...original,
          organizationId: host,
          name: `${original.name} edited`,
        },
      },
      [
        ["date", "data", "startDate"],
        ["date", "data", "endDate"],
      ],
    );
    expect(updated.status()).toBe(200);
    const updatedBody = updatedProjectResponse.parse(await updated.json());
    expect(updatedBody.json.project.name).toBe(`${original.name} edited`);
    expect(updatedBody.json.project).not.toHaveProperty("creationOperationId");
    expect(updatedBody.json.project).not.toHaveProperty(
      "creationOperationFingerprint",
    );

    const replay = await rpc(costContext, cost, "projects/create", request);
    expect(replay.status()).toBe(200);
    expect(createdProjectResponse.parse(await replay.json())).toEqual(
      createdBody,
    );
    expect(
      await db
        .select({
          id: projectsTable.id,
          name: projectsTable.name,
          operationId: projectsTable.creationOperationId,
        })
        .from(projectsTable)
        .where(eq(projectsTable.organizationId, host)),
    ).toEqual([
      {
        id: createdBody.json.id,
        name: `${original.name} edited`,
        operationId,
      },
    ]);
    expect(
      await db
        .select({ userId: hostProjectAssignmentsTable.userId })
        .from(hostProjectAssignmentsTable)
        .where(eq(hostProjectAssignmentsTable.projectId, createdBody.json.id)),
    ).toEqual([{ userId: actor.id }]);
  } finally {
    await costContext.close();
    await calculatorContext.close();
  }
});
