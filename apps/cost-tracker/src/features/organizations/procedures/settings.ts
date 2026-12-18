import { openapi } from "@orpc/openapi";
import { z } from "zod";

import {
  OrganizationSettingsSchema,
  UpdateOrganizationSettingsInputSchema,
} from "@/features/organizations/validation-schemas";
import { auth } from "@/lib/auth";
import { normalizeBetterAuthError } from "@/lib/orpc/better-auth-errors";
import { createSituationErrors } from "@/lib/orpc/errors";
import { authorized } from "@/lib/orpc/middleware";

export const getSettings = authorized
  .output(OrganizationSettingsSchema)
  .meta(
    openapi({
      tags: ["Organizations"],
      summary: "Get organization settings",
    }),
  )
  .handler(async ({ context, errors }) => {
    if (!context.session.activeOrganizationId)
      throw createSituationErrors(errors).selectOrganization();
    try {
      const organization = await auth.api.getFullOrganization({
        headers: context.headers,
        query: { organizationId: context.session.activeOrganizationId },
      });
      return OrganizationSettingsSchema.parse(organization);
    } catch (error) {
      throw normalizeBetterAuthError(error, createSituationErrors(errors));
    }
  });

export const updateSettings = authorized
  .input(UpdateOrganizationSettingsInputSchema)
  .output(z.object({ success: z.literal(true) }))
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
      return { success: true };
    } catch (error) {
      throw normalizeBetterAuthError(error, createSituationErrors(errors));
    }
  });
