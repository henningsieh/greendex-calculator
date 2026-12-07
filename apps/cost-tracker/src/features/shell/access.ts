import "server-only";
import { unstable_rethrow } from "next/navigation";

import { canViewPartnerNetwork } from "@/features/organizations/access";
import type { DestinationAvailability } from "@/features/shell/types";
import { orpc } from "@/lib/orpc/orpc";
import { getSession } from "@/lib/session";

const NO_DESTINATIONS: DestinationAvailability = {
  dashboard: false,
  projects: false,
  claims: false,
  partners: false,
  organization: false,
};

/**
 * The one place that decides which destinations exist for the caller.
 *
 * Reuses the authoritative procedures and gates of the current pages instead of
 * restating a permission rule: `projects.scopes` for the Project scopes the
 * caller can open, `claims.claimQueuePageAccess` for the Hosting side's Claim
 * Review, `canViewPartnerNetwork` for Partner. Fail-closed: a failing lookup
 * hides the destination instead of offering one that would refuse.
 */
export async function resolveDestinationAvailability(): Promise<DestinationAvailability> {
  const session = await getSession();
  if (!session?.session.activeOrganizationId) return NO_DESTINATIONS;

  const [scopes, reviewAccess, partners, hostedProjects] = await Promise.all([
    guard(
      async () => {
        const available = await orpc.projects.scopes();
        return {
          hosted: available.hosted,
          any: available.hosted || available.partner,
        };
      },
      { hosted: false, any: false },
    ),
    guard(async () => (await orpc.claims.claimQueuePageAccess()).allowed, false),
    guard(() => canViewPartnerNetwork(), false),
    // The read permission alone does not make an Organization a host: a
    // Partner-only Organization holds it too. Only a hosted Project produces a
    // queue to review.
    guard(
      async () =>
        (await orpc.projects.listHosted({ pageSize: 25 })).metrics.whole
          .projectCount,
      0,
    ),
  ]);

  // Reviewing needs both: the permission to review and an Organization that
  // actually hosts a Project. A Partner-only Organization has no queue, even
  // when its Owner holds the Organization-wide read permission.
  const claims = reviewAccess && hostedProjects > 0;

  // The Dashboard only summarises Projects the caller may already read.
  return {
    dashboard: scopes.any,
    projects: scopes.any,
    claims,
    partners,
    organization: true,
  };
}

async function guard<T>(check: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await check();
  } catch (error) {
    unstable_rethrow(error);
    console.error("Destination gate lookup failed", { error });
    return fallback;
  }
}
