import "server-only";
import { createRouterClient } from "@orpc/server";
import { io } from "next/cache";
import { headers } from "next/headers";
import { cache } from "react";

import { rethrowRenderControlFlow } from "@/lib/orpc/render-errors";

async function createPageAccessClient() {
  const { pageAccessRouter } = await import("@/lib/orpc/page-access-router");
  return createRouterClient(pageAccessRouter, {
    context: { headers: await headers() },
  });
}

async function readSpaAccess<T>(
  lookup: (
    client: Awaited<ReturnType<typeof createPageAccessClient>>,
  ) => Promise<T>,
  gate: string,
) {
  await io();
  try {
    const client = await createPageAccessClient();
    return { kind: "resolved", access: await lookup(client) } as const;
  } catch (error) {
    await rethrowRenderControlFlow(error);
    console.error("SPA access lookup failed", { gate, error });
    return { kind: "failed", error } as const;
  }
}

export const readSpaProjectAccess = cache(() =>
  readSpaAccess((client) => client.spaProjectAccess(), "project-capabilities"),
);

export const readSpaStaffScope = cache(() =>
  readSpaAccess((client) => client.spaStaffScope(), "staff-scope"),
);

export async function resolveSpaProjectAccess() {
  const result = await readSpaProjectAccess();
  if (result.kind === "failed") throw result.error;
  return result.access;
}

export async function resolveSpaStaffScope() {
  const result = await readSpaStaffScope();
  if (result.kind === "failed") throw result.error;
  return result.access;
}

export async function visibleHostedProjectExists() {
  await io();
  try {
    const client = await createPageAccessClient();
    return await client.hostedProjectExists();
  } catch (error) {
    await rethrowRenderControlFlow(error);
    throw error;
  }
}
