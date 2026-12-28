import "server-only";
import { createRouterClient } from "@orpc/server";
import { io } from "next/cache";
import { headers } from "next/headers";
import { cache } from "react";

import { rethrowRenderControlFlow } from "@/lib/orpc/render-errors";

export const readSpaProjectAccess = cache(async () => {
  await io();
  try {
    const { pageAccessRouter } = await import("@/lib/orpc/page-access-router");
    const client = createRouterClient(pageAccessRouter, {
      context: { headers: await headers() },
    });
    return { kind: "resolved", access: await client.spaProjectAccess() } as const;
  } catch (error) {
    await rethrowRenderControlFlow(error);
    console.error("SPA access lookup failed", {
      gate: "project-capabilities",
      error,
    });
    return { kind: "failed", error } as const;
  }
});

export async function resolveSpaProjectAccess() {
  const result = await readSpaProjectAccess();
  if (result.kind === "failed") throw result.error;
  return result.access;
}
