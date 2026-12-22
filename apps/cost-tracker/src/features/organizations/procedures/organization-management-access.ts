import "server-only";
import { db } from "@greendex/database";
import { member } from "@greendex/database/schema";
import { and, eq } from "drizzle-orm";

import { canManageStaffInvitations } from "@/features/organizations/staff-invitation-policy";
import { createSituationErrors } from "@/lib/orpc/errors";
import type { authorized } from "@/lib/orpc/middleware";

type ProcedureErrors = Parameters<
  Parameters<typeof authorized.use>[0]
>[0]["errors"];

export function requireActiveOrganization(
  activeOrganizationId: string | null | undefined,
  errors: ProcedureErrors,
): string {
  if (!activeOrganizationId) {
    throw createSituationErrors(errors).selectOrganization();
  }
  return activeOrganizationId;
}

export async function requireOrganizationManager(
  userId: string,
  organizationId: string,
  errors: ProcedureErrors,
): Promise<string> {
  const [membership] = await db
    .select({ role: member.role })
    .from(member)
    .where(
      and(eq(member.organizationId, organizationId), eq(member.userId, userId)),
    )
    .limit(1);

  if (!membership) {
    throw createSituationErrors(errors).notMember();
  }

  if (canManageStaffInvitations(membership.role)) return membership.role;

  throw createSituationErrors(errors).organizationManagementRequired();
}
