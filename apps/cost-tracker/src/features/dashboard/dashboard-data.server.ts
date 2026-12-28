import type { DashboardData } from "@/features/dashboard/types";
import { resolveSpaProjectAccess } from "@/features/projects/spa-access";
import { orpc } from "@/lib/orpc/orpc";
import { rethrowRenderControlFlow } from "@/lib/orpc/render-errors";

/**
 * One read for the Dashboard, done on the server inside the page's Suspense
 * boundary: when the boundary resolves, every figure exists. Nothing is fetched
 * afterwards on the client, so the numbers cannot arrive in a second, invisible
 * loading phase.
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

  const [hosted, partner, reviewQueue] = await Promise.all([
    access.hosted ? orpc.projects.listHosted({ pageSize: 25 }) : null,
    access.partner ? orpc.projects.listPartner({ pageSize: 25 }) : null,
    access.hosted ? orpc.claims.listReviewQueue({ pageSize: 25 }) : null,
  ]);

  return {
    hosted,
    partner,
    claimsToReview: reviewQueue ? reviewQueue.metrics.whole.claimCount : null,
  };
}
