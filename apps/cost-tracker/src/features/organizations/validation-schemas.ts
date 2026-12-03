import {
  ORGANIZATION_ROLES,
  isValidOrganizationRole,
} from "@greendex/auth/permissions";
import { EU_COUNTRY_CODES } from "@greendex/config/eu-countries";
import {
  IDENTIFIER_MAX_LENGTH,
  invitation,
  organization,
} from "@greendex/database/schema";
import { createSelectSchema } from "drizzle-zod";
import { z } from "zod";

export const OrganizationOptionSchema = createSelectSchema(organization).pick({
  id: true,
  name: true,
});

export const OrganizationIdSchema = createSelectSchema(organization)
  .shape.id.trim()
  .min(1)
  .max(IDENTIFIER_MAX_LENGTH);

export const OptionalEmptyInputSchema = z.object({}).optional();

export const AcceptOrganizationInvitationInputSchema = z.object({
  invitationId: createSelectSchema(invitation)
    .shape.id.min(1)
    .max(IDENTIFIER_MAX_LENGTH),
});

export const OrganizationSearchInputSchema = z.object({
  search: z.string().trim().min(1).max(128),
});

export const OrganizationSettingsSchema = OrganizationOptionSchema.extend({
  country: z.enum(EU_COUNTRY_CODES),
});

export const OrganizationSettingsInputSchema = z.object({
  name: z.string().trim().min(1),
  country: z.enum(EU_COUNTRY_CODES),
});

export const STAFF_ROLES = [
  ORGANIZATION_ROLES.OrganizationOwner,
  ORGANIZATION_ROLES.OrganizationAdmin,
] as const;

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
  email: NormalizedEmailSchema,
  role: StaffRoleSchema,
});
