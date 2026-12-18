import { openapi } from "@orpc/openapi";
import { z } from "zod";

import {
  OrganizationIdSchema,
  OrganizationScopeInputSchema,
  OrganizationSettingsSchema,
  UpdateOrganizationSettingsInputSchema,
} from "@/features/organizations/validation-schemas";
import { auth } from "@/lib/auth";
import { normalizeBetterAuthError } from "@/lib/orpc/better-auth-errors";
import { createSituationErrors } from "@/lib/orpc/errors";
import { authorized } from "@/lib/orpc/middleware";

export const getSettings = authorized
  .input(OrganizationScopeInputSchema)
  .output(OrganizationSettingsSchema)
  .meta(
    openapi({
      tags: ["Organizations"],
      summary: "Get organization settings",
    }),
  )
  .handler(async ({ context, errors, input }) => {
    const activeOrganizationId = context.session.activeOrganizationId;
    if (!activeOrganizationId)
      throw createSituationErrors(errors).selectOrganization();
    if (input.organizationId !== activeOrganizationId)
      throw createSituationErrors(errors).organizationChanged();
    try {
      const organization = await auth.api.getFullOrganization({
        headers: context.headers,
        query: { organizationId: activeOrganizationId },
      });
      return OrganizationSettingsSchema.parse(organization);
    } catch (error) {
      throw normalizeBetterAuthError(error, createSituationErrors(errors));
    }
  });

export const updateSettings = authorized
  .input(UpdateOrganizationSettingsInputSchema)
  .output(
    z.object({ success: z.literal(true), organizationId: OrganizationIdSchema }),
  )
  .meta(
    openapi({
      tags: ["Organizations"],
      summary: "Update the organization settings",
    }),
  )
  .handler(async ({ context, input, errors }) => {
    const activeOrganizationId = context.session.activeOrganizationId;
    if (!activeOrganizationId)
      throw createSituationErrors(errors).selectOrganization();
    if (input.organizationId !== activeOrganizationId)
      throw createSituationErrors(errors).organizationChanged();
    try {
      // Better Auth enforces organization:update against this active Membership.
      await auth.api.updateOrganization({
        headers: context.headers,
        body: {
          organizationId: activeOrganizationId,
          data: { name: input.name, country: input.country },
        },
      });
      return { success: true, organizationId: activeOrganizationId };
    } catch (error) {
      throw normalizeBetterAuthError(error, createSituationErrors(errors));
    }
  });
