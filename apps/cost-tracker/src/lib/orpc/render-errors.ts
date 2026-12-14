import "server-only";
import { ORPCError } from "@orpc/server";
import { redirect, unstable_rethrow } from "next/navigation";

import { getSafeErrorSituation } from "@/lib/orpc/error-contract";

/** A session can expire after the initial shell check but before a protected read. */
export function rethrowRenderControlFlow(error: unknown) {
  unstable_rethrow(error);
  if (
    error instanceof ORPCError &&
    getSafeErrorSituation(error)?.reason === "SESSION_REQUIRED"
  ) {
    redirect("/login");
  }
}
