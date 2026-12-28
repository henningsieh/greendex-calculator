import "server-only";
import { io } from "next/cache";
import { cache } from "react";

import { orpc } from "@/lib/orpc/orpc";
import { isPresentationRefusal } from "@/lib/orpc/presentation-refusal";
import { rethrowRenderControlFlow } from "@/lib/orpc/render-errors";

export const resolveClaimQueuePageAccess = cache(async () => {
  await io();
  try {
    const { allowed } = await orpc.claims.claimQueuePageAccess();
    return allowed;
  } catch (error) {
    await rethrowRenderControlFlow(error);
    if (isPresentationRefusal(error)) return false;
    throw error;
  }
});
