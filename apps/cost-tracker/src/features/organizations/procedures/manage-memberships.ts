import "server-only";
import { db } from "@greendex/database";
import { member, organization } from "@greendex/database/schema";
import { openapi } from "@orpc/openapi";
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
import { createTransactionAuth } from "@/lib/auth";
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

async function lockMembershipForManagement(
  tx: Parameters<typeof createTransactionAuth>[0],
  {
    organizationId,
    membershipId,
  }: { organizationId: string; membershipId: string },
) {
  // Serialize role changes and removals before Better Auth counts Owners,
  // without blocking foreign-key checks for writes that preserve Owners.
  await tx
    .select({ id: organization.id })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .for("no key update");
  // Hold the target lock through the write to protect the role baseline.
  const [target] = await tx
    .select({ role: member.role })
    .from(member)
    .where(
      and(eq(member.id, membershipId), eq(member.organizationId, organizationId)),
    )
    .for("update");
  return target;
}

export const updateMemberRoles = scopedMembership
  .input(UpdateMemberRolesInputSchema)
  .output(MembershipWriteResultSchema)
  .meta(
    openapi({
      tags: ["Organizations"],
      summary: "Update Organization Membership roles",
    }),
  )
  .handler(async ({ context, errors, input }) => {
    await db.transaction(async (tx) => {
      const target = await lockMembershipForManagement(tx, context);
      const situations = createSituationErrors(errors);
      if (!target) throw situations.notFound();
      const storedRoles = new Set(
        target.role.split(",").map((role) => role.trim()),
      );
      const expectedRoles = new Set(input.expectedRoles);
      if (
        storedRoles.size !== expectedRoles.size ||
        [...expectedRoles].some((role) => !storedRoles.has(role))
      ) {
        throw situations.conflict();
      }
      await createTransactionAuth(tx).api.updateMemberRole({
        headers: context.headers,
        body: {
          organizationId: context.organizationId,
          memberId: context.membershipId,
          role: [...new Set(input.roles)],
        },
      });
    });
    return { success: true as const, affectsActor: context.affectsActor };
  });

export const removeMembership = scopedMembership
  .output(MembershipWriteResultSchema)
  .meta(
    openapi({
      tags: ["Organizations"],
      summary: "Remove an Organization Membership",
    }),
  )
  .handler(async ({ context, errors }) => {
    const { headers } = await db.transaction(async (tx) => {
      const target = await lockMembershipForManagement(tx, context);
      if (!target) throw createSituationErrors(errors).notFound();
      return createTransactionAuth(tx).api.removeMember({
        returnHeaders: true,
        headers: context.headers,
        body: {
          organizationId: context.organizationId,
          memberIdOrEmail: context.membershipId,
        },
      });
    });
    for (const cookie of headers?.getSetCookie() ?? []) {
      context.resHeaders?.append("set-cookie", cookie);
    }
    return { success: true as const, affectsActor: context.affectsActor };
  });
