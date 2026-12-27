import "server-only";
import { headers } from "next/headers";

import { createSituationErrors } from "@/lib/orpc/errors";
import { hasCostTrackerPermissions } from "@/lib/orpc/middleware";
import { isPresentationRefusal } from "@/lib/orpc/presentation-refusal";
import { getSession } from "@/lib/session";

/** SPA access uses the same Organization-wide grant as the picker and inbox. */
export async function resolvePartnersOrganizationId(): Promise<
  string | undefined
> {
  const organizationId = (await getSession())?.session.activeOrganizationId;
  if (!organizationId) return undefined;

  try {
    const allowed = await hasCostTrackerPermissions(
      await headers(),
      { projectPartnership: ["create"] },
      organizationId,
    );
    return allowed ? organizationId : undefined;
  } catch (error) {
    if (isPresentationRefusal(error)) return undefined;
    throw error;
  }
}

export async function requirePartnersAccess(): Promise<string> {
  const organizationId = await resolvePartnersOrganizationId();
  if (!organizationId) throw createSituationErrors().accessDenied();
  return organizationId;
}
