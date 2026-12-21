import "server-only";
import { db } from "@greendex/database";
import { member } from "@greendex/database/schema";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import {
  requireActiveOrganization,
  requireOrganizationManager,
} from "@/features/organizations/procedures/organization-management-access";
import {
  MembershipTargetSchema,
  UpdateMemberRolesInputSchema,
} from "@/features/organizations/validation-schemas";
import { auth } from "@/lib/auth";
import { createSituationErrors } from "@/lib/orpc/errors";
import { authorized } from "@/lib/orpc/middleware";

const scopedMembership = authorized
  .input(MembershipTargetSchema)
  .use(async ({ context, errors, next }, input) => {
    const organizationId = requireActiveOrganization(
      context.session.activeOrganizationId,
      errors,
    );
    const situations = createSituationErrors(errors);
    if (input.organizationId !== organizationId)
      throw situations.organizationChanged();
    await requireOrganizationManager(context.user.id, organizationId, errors);

    const [target] = await db
      .select({ id: member.id, userId: member.userId })
      .from(member)
      .where(
        and(
          eq(member.id, input.membershipId),
          eq(member.organizationId, organizationId),
        ),
      )
      .limit(1);
    if (!target) throw situations.notFound();

    return next({
      context: {
        organizationId,
        membershipId: target.id,
        affectsActor: target.userId === context.user.id,
      },
    });
  });

const MembershipWriteResultSchema = z.object({
  success: z.literal(true),
  affectsActor: z.boolean(),
});

export const updateMemberRoles = scopedMembership
  .input(UpdateMemberRolesInputSchema)
  .output(MembershipWriteResultSchema)
  .handler(async ({ context, input }) => {
    await auth.api.updateMemberRole({
      headers: context.headers,
      body: {
        organizationId: context.organizationId,
        memberId: context.membershipId,
        role: [...new Set(input.roles)],
      },
    });
    return { success: true as const, affectsActor: context.affectsActor };
  });

export const removeMembership = scopedMembership
  .output(MembershipWriteResultSchema)
  .handler(async ({ context }) => {
    const { headers } = await auth.api.removeMember({
      returnHeaders: true,
      headers: context.headers,
      body: {
        organizationId: context.organizationId,
        memberIdOrEmail: context.membershipId,
      },
    });
    for (const cookie of headers?.getSetCookie() ?? []) {
      context.resHeaders?.append("set-cookie", cookie);
    }
    return { success: true as const, affectsActor: context.affectsActor };
  });
