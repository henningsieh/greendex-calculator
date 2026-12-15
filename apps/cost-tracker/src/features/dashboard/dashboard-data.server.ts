import type { DashboardData } from "@/features/dashboard/types";
import { orpc } from "@/lib/orpc/orpc";
import { rethrowRenderControlFlow } from "@/lib/orpc/render-errors";

async function canReviewClaims(): Promise<boolean> {
  try {
    return (await orpc.claims.claimQueuePageAccess()).allowed;
  } catch (error) {
    await rethrowRenderControlFlow(error);
    return false;
  }
}

/**
 * One read for the Dashboard, done on the server inside the page's Suspense
 * boundary: when the boundary resolves, every figure exists. Nothing is fetched
 * afterwards on the client, so the numbers cannot arrive in a second, invisible
 * loading phase.
 */
export async function readDashboard(): Promise<DashboardData> {
  const { requireSession } = await import("@/lib/session");
  await requireSession();
  try {
    return await loadDashboard();
  } catch (error) {
    await rethrowRenderControlFlow(error);
    throw error;
  }
}

async function loadDashboard(): Promise<DashboardData> {
  const [hosted, partner, canReview] = await Promise.all([
    orpc.projects.listHosted({ pageSize: 25 }),
    orpc.projects.listPartner({ pageSize: 25 }),
    canReviewClaims(),
  ]);

  const claimsToReview = canReview
    ? (await orpc.claims.listReviewQueue({ pageSize: 25 })).metrics.whole
        .claimCount
    : null;

  return { hosted, partner, claimsToReview };
}
