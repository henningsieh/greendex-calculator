import "server-only";
import { headers } from "next/headers";

import { assignedPartnershipIds } from "@/features/partnerships/procedures/assigned-partnerships";
import { hasCostTrackerPermissions } from "@/lib/orpc/middleware";
import { rethrowRenderControlFlow } from "@/lib/orpc/render-errors";
import { getSession } from "@/lib/session";

/**
 * Resolves the caller's role in the active Organization for presentation-only
 * gates. Fail-closed: any lookup failure yields `undefined`, so callers hide
 * UI they cannot justify. Procedures enforce authoritatively regardless.
 */
export async function resolveActiveMembershipRole(): Promise<string | undefined> {
  try {
    // Lazy so pages that only need the assignment gate below never load the
    // auth/email/env chain in light rendering or test environments.
    const { auth } = await import("@/lib/auth");
    const session = await getSession();
    const organizationId = session?.session.activeOrganizationId;
    if (!organizationId) return undefined;
    const membership = await auth.api.getActiveMemberRole({
      headers: await headers(),
      query: { organizationId },
    });
    return membership.role;
  } catch (error) {
    // Prerender interruptions are framework control flow, not access denials.
    await rethrowRenderControlFlow(error);
    console.error("Active Organization role lookup failed", { error });
    return undefined;
  }
}

/**
 * Presentation-only gate for the Partners page and nav entry.
 * Composes the exact checks securing projectPartnerships.list: the same
 * Organization-wide read permission, else an explicit coordinator assignment
 * in the active Organization. No role strings of its own. Fail-closed.
 */
export async function canViewPartnerNetwork(): Promise<boolean> {
  try {
    const requestHeaders = await headers();
    const session = await getSession();
    const activeOrganizationId = session?.session.activeOrganizationId;
    const userId = session?.user.id;
    if (!activeOrganizationId || !userId) return false;
    if (
      await hasCostTrackerPermissions(requestHeaders, {
        project: ["read"],
        projectPartnership: ["read"],
      })
    )
      return true;
    const assigned = await assignedPartnershipIds(userId, activeOrganizationId);
    return assigned.length > 0;
  } catch (error) {
    // Prerender interruptions are framework control flow, not access denials.
    await rethrowRenderControlFlow(error);
    console.error("Partner network access lookup failed", { error });
    return false;
  }
}
