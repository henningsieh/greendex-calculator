import "server-only";
import { getLocale } from "@greendex/i18n/server";
import { ORPCError } from "@orpc/server";

import { redirect } from "@/lib/i18n/routing";
import { getSafeErrorSituation } from "@/lib/orpc/error-contract";
import { rethrowRequestControlFlow } from "@/lib/orpc/request-control-flow";

/** A session can expire after the initial shell check but before a protected read. */
export async function rethrowRenderControlFlow(error: unknown) {
  rethrowRequestControlFlow(error);
  if (
    error instanceof ORPCError &&
    getSafeErrorSituation(error)?.reason === "SESSION_REQUIRED"
  ) {
    redirect({ href: "/login", locale: await getLocale() });
  }
}
