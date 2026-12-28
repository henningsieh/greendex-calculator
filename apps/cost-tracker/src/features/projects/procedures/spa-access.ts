import "server-only";
import {
  activeProjectMembershipRole,
  projectCoordinationScope,
} from "@greendex/auth/project-coordination";
import { db } from "@greendex/database";
import { projectsTable } from "@greendex/database/schema";
import { ORPCError } from "@orpc/server";
import { and } from "drizzle-orm";
import { cache } from "react";

import { assignedPartnershipIds } from "@/features/partnerships/procedures/assigned-partnerships";
import { assignedHostProjectIds } from "@/features/projects/procedures/assigned-host-projects";
import { getHostedProjectScopeFilters } from "@/features/projects/procedures/list";
import { getSafeErrorSituation } from "@/lib/orpc/error-contract";
import { getErrorStatus } from "@/lib/orpc/error-status";
import { authorized, hasCostTrackerPermissions } from "@/lib/orpc/middleware";

export const noSpaProjectAccess = {
  hosted: false,
  partner: false,
  canCreate: false,
};

type AccessContext = Parameters<
  Parameters<typeof authorized.use>[0]
>[0]["context"];

const readStaffProjectScope = cache(
  async (userId: string, organizationId: string) => {
    const role = await activeProjectMembershipRole(db, userId, organizationId);
    return role ? projectCoordinationScope(role) : "none";
  },
);

async function getStaffProjectScope({ headers, session, user }: AccessContext) {
  const organizationId = session.activeOrganizationId;
  if (!organizationId) return;
  const scope = await readStaffProjectScope(user.id, organizationId);
  if (scope !== "none")
    return { scope, organizationId, userId: user.id, headers };
}

export const spaStaffScope = authorized.handler(async ({ context }) => {
  const staff = await getStaffProjectScope(context);
  return staff?.scope ?? "none";
});

type StaffProjectScope = NonNullable<
  Awaited<ReturnType<typeof getStaffProjectScope>>
>;

async function hasHostedAccess(staff: StaffProjectScope) {
  const { headers, organizationId, userId, scope } = staff;
  if (scope === "organization")
    return hasProjectPermission(headers, { project: ["read"] }, organizationId);
  return (await assignedHostProjectIds(userId, organizationId)).length > 0;
}

async function canOfferProjectCreation(headers: Headers, organizationId: string) {
  try {
    return await hasProjectPermission(
      headers,
      { project: ["create"] },
      organizationId,
    );
  } catch (error) {
    if (
      !(error instanceof ORPCError) ||
      (getErrorStatus(error.code) < 500 && error.code !== "TOO_MANY_REQUESTS")
    )
      throw error;
    console.error("SPA access lookup failed", { gate: "project-create", error });
    return false;
  }
}

export const spaProjectAccess = authorized.handler(async ({ context }) => {
  const staff = await getStaffProjectScope(context);
  if (!staff) return noSpaProjectAccess;

  const { scope, organizationId, userId, headers } = staff;
  if (scope === "organization") {
    const [hosted, partner, canCreate] = await Promise.all([
      hasHostedAccess(staff),
      hasProjectPermission(
        headers,
        { project: ["read"], projectPartnership: ["read"] },
        organizationId,
      ),
      canOfferProjectCreation(headers, organizationId),
    ]);
    return { hosted, partner, canCreate };
  }

  const [hosted, partner] = await Promise.all([
    hasHostedAccess(staff),
    assignedPartnershipIds(userId, organizationId).then((ids) => ids.length > 0),
  ]);
  return { hosted, partner, canCreate: false };
});

export const hostedProjectExists = authorized.handler(async ({ context }) => {
  const staff = await getStaffProjectScope(context);
  if (!staff || !(await hasHostedAccess(staff))) return false;
  if (staff.scope === "assigned") return true;

  const rows = await db
    .select({ id: projectsTable.id })
    .from(projectsTable)
    .where(and(...getHostedProjectScopeFilters(staff.organizationId)))
    .limit(1);
  return rows.length > 0;
});

async function hasProjectPermission(
  ...args: Parameters<typeof hasCostTrackerPermissions>
) {
  try {
    return await hasCostTrackerPermissions(...args);
  } catch (error) {
    const reason =
      error instanceof ORPCError && getSafeErrorSituation(error)?.reason;
    if (
      reason === "ACCESS_DENIED" ||
      reason === "ORGANIZATION_MEMBERSHIP_REQUIRED" ||
      reason === "ACTIVE_ORGANIZATION_REQUIRED"
    )
      return false;
    throw error;
  }
}
