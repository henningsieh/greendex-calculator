import { isValidOrganizationRole } from "@greendex/auth/permissions";
import {
  IDENTIFIER_MAX_LENGTH,
  invitation,
  organization,
} from "@greendex/database/schema";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod";

import { STAFF_ROLES } from "@/features/organizations/staff-invitation-policy";

export const OrganizationOptionSchema = createSelectSchema(organization).pick({
  id: true,
  name: true,
});

export const OrganizationIdSchema = createSelectSchema(organization)
  .shape.id.trim()
  .min(1)
  .max(IDENTIFIER_MAX_LENGTH);

export const OrganizationScopeInputSchema = z.object({
  organizationId: OrganizationIdSchema,
});

export const OptionalEmptyInputSchema = z.object({}).optional();

export const AcceptOrganizationInvitationInputSchema = z.object({
  invitationId: createSelectSchema(invitation)
    .shape.id.min(1)
    .max(IDENTIFIER_MAX_LENGTH),
});

export const CancelOrganizationInvitationInputSchema =
  AcceptOrganizationInvitationInputSchema.extend({
    organizationId: OrganizationIdSchema,
  });

export const OrganizationSearchInputSchema = z.object({
  search: z.string().trim().min(1).max(128),
});

export const OrganizationSettingsSchema = createSelectSchema(organization).pick({
  id: true,
  name: true,
  country: true,
});

export const ORGANIZATION_NAME_MIN_LENGTH = 2;
export const ORGANIZATION_NAME_MAX_LENGTH = 100;

export const OrganizationWriteFieldsSchema = createInsertSchema(organization, {
  name: (schema) =>
    schema
      .trim()
      .min(ORGANIZATION_NAME_MIN_LENGTH)
      .max(ORGANIZATION_NAME_MAX_LENGTH),
}).pick({
  name: true,
  country: true,
});

export const OrganizationSettingsInputSchema = OrganizationWriteFieldsSchema;

export const UpdateOrganizationSettingsInputSchema =
  OrganizationSettingsInputSchema.extend(OrganizationScopeInputSchema.shape);

export const INVALID_ROLE_MESSAGE = "Use a defined Organization role.";

export const StaffRoleSchema = z
  .string()
  .refine(isValidOrganizationRole, INVALID_ROLE_MESSAGE)
  .pipe(z.enum(STAFF_ROLES));

export const NormalizedEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email());

export const InviteStaffInputSchema = z.object({
  organizationId: OrganizationIdSchema,
  email: NormalizedEmailSchema,
  role: StaffRoleSchema,
});
