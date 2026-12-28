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

export const readSpaProjectAccess = cache(async () => {
  await io();
  try {
    const client = await createPageAccessClient();
    return { kind: "resolved", access: await client.spaProjectAccess() } as const;
  } catch (error) {
    await rethrowRenderControlFlow(error);
    console.error("SPA Project access lookup failed", { error });
    return { kind: "failed", error } as const;
  }
});

export async function resolveSpaProjectAccess() {
  const result = await readSpaProjectAccess();
  if (result.kind === "failed") throw result.error;
  return result.access;
}

export async function visibleHostedProjectExists() {
  try {
    const client = await createPageAccessClient();
    return await client.hostedProjectExists();
  } catch (error) {
    await rethrowRenderControlFlow(error);
    throw error;
  }
}
