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

  const [scopes, claims, partners] = await Promise.all([
    guard(async () => {
      const available = await orpc.projects.scopes();
      return available.hosted || available.partner;
    }),
    guard(async () => (await orpc.claims.claimQueuePageAccess()).allowed),
    guard(() => canViewPartnerNetwork()),
  ]);

  // The Dashboard only summarises Projects the caller may already read.
  return {
    dashboard: scopes,
    projects: scopes,
    claims,
    partners,
    organization: true,
  };
}

async function guard(check: () => Promise<boolean>): Promise<boolean> {
  try {
    return await check();
  } catch (error) {
    unstable_rethrow(error);
    console.error("Destination gate lookup failed", { error });
    return false;
  }
}
