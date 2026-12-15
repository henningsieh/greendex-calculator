import "server-only";
import type { QueryClient } from "@tanstack/react-query";

import { canViewPartnerNetwork } from "@/features/organizations/access";
import { getProjectAvailableScopesQueryOptions } from "@/features/projects/list-query-options";
import type { DestinationAvailability } from "@/features/shell/types";
import { orpc } from "@/lib/orpc/orpc";
import { rethrowRenderControlFlow } from "@/lib/orpc/render-errors";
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
export async function resolveDestinationAvailability(
  queryClient: QueryClient,
): Promise<DestinationAvailability> {
  const session = await getSession();
  if (!session?.session.activeOrganizationId) return NO_DESTINATIONS;

  const [scopes, reviewAccess, partners] = await Promise.all([
    guard(() => queryClient.query(getProjectAvailableScopesQueryOptions()), {
      hosted: false,
      partner: false,
    }),
    guard(async () => (await orpc.claims.claimQueuePageAccess()).allowed, false),
    guard(() => canViewPartnerNetwork(), false),
  ]);

  // Reviewing needs both: the permission to review and an Organization that
  // actually hosts a Project. A Partner-only Organization has no queue, even
  // when its Owner holds the Organization-wide read permission.
  const claims = reviewAccess && scopes.hosted;
  const hasProjects = scopes.hosted || scopes.partner;

  // The Dashboard only summarises Projects the caller may already read.
  return {
    dashboard: hasProjects,
    projects: hasProjects,
    claims,
    partners,
    organization: true,
  };
}

async function guard<T>(check: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await check();
  } catch (error) {
    await rethrowRenderControlFlow(error);
    console.error("Destination gate lookup failed", { error });
    return fallback;
  }
}
