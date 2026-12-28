import "server-only";
import { resolvePartnersOrganizationId } from "@/features/partnerships/spa-access";
import { noSpaProjectAccess } from "@/features/projects/procedures/spa-access";
import {
  readSpaProjectAccess,
  readSpaStaffScope,
} from "@/features/projects/spa-access";
import type { DestinationAvailability } from "@/features/shell/types";
import { rethrowRenderControlFlow } from "@/lib/orpc/render-errors";
import { hasOrganizationMembership } from "@/lib/session";

const NO_DESTINATIONS: DestinationAvailability = {
  dashboard: false,
  projects: false,
  "claim-reviews": false,
  partners: false,
  organization: false,
};

export async function resolveDestinationAvailability(): Promise<DestinationAvailability> {
  if (!(await hasOrganizationMembership())) return NO_DESTINATIONS;

  const [access, staff, partners] = await Promise.all([
    resolveShellProjectAccess(),
    readSpaStaffScope(),
    canAccessPartners(),
  ]);

  const hasProjects = access.hosted || access.partner;
  return {
    dashboard: hasProjects,
    projects: hasProjects,
    "claim-reviews": staff.kind === "resolved" && staff.access !== "none",
    partners,
    organization: true,
  };
}

export async function resolveShellProjectAccess() {
  const result = await readSpaProjectAccess();
  return result.kind === "resolved" ? result.access : noSpaProjectAccess;
}

async function canAccessPartners() {
  try {
    return Boolean(await resolvePartnersOrganizationId());
  } catch (error) {
    await rethrowRenderControlFlow(error);
    console.error("Destination gate lookup failed", { error });
    return false;
  }
}
