import { ORPCError } from "@orpc/server";

import type { DashboardData } from "@/features/dashboard/types";
import { resolveSpaProjectAccess } from "@/features/projects/spa-access";
import { getSafeErrorSituation } from "@/lib/orpc/error-contract";
import { orpc } from "@/lib/orpc/orpc";
import { isPresentationRefusal } from "@/lib/orpc/presentation-refusal";
import { rethrowRenderControlFlow } from "@/lib/orpc/render-errors";

/**
 * One read for the Dashboard, done on the server inside the page's Suspense
 * boundary. Unavailable figures are omitted rather than fetched on the client.
 */
export async function readDashboard(): Promise<DashboardData | null> {
  const { requireSession } = await import("@/lib/session");
  await requireSession();
  try {
    return await loadDashboard();
  } catch (error) {
    await rethrowRenderControlFlow(error);
    throw error;
  }
}

async function loadDashboard(): Promise<DashboardData | null> {
  const access = await resolveSpaProjectAccess();
  if (!access.hosted && !access.partner) return null;

  // Admit the required Project reads before spending shared listing quota on
  // the optional Claim Review count.
  const [hosted, partner] = await Promise.all([
    access.hosted ? orpc.projects.listHosted({ pageSize: 25 }) : null,
    access.partner ? orpc.projects.listPartner({ pageSize: 25 }) : null,
  ]);
  const claimsToReview = access.hosted ? await readClaimReviewCount() : null;

  return { hosted, partner, claimsToReview };
}

async function readClaimReviewCount(): Promise<number | null> {
  try {
    const queue = await orpc.claims.listReviewQueue({ pageSize: 25 });
    return queue.metrics.whole.claimCount;
  } catch (error) {
    await rethrowRenderControlFlow(error);
    if (!isPresentationRefusal(error)) {
      const situation =
        error instanceof ORPCError ? getSafeErrorSituation(error) : undefined;
      console.error("Could not load the Dashboard Claim Review count", {
        code: situation?.code ?? "UNCLASSIFIED",
        reason: situation?.reason,
      });
    }
    return null;
  }
}
