import type { z } from "zod";

import type { ProtectedPage } from "@/features/breadcrumbs/types";
import type {
  OrganizationOptionSchema,
  OrganizationSettingsInputSchema,
  StaffRoleSchema,
} from "@/features/organizations/validation-schemas";

export type OrganizationPageKind = Extract<ProtectedPage, "settings" | "team">;
export type OrganizationSettingsValues = z.infer<
  typeof OrganizationSettingsInputSchema
>;

export type {
  StaffOrganizationContext,
  OrganizationMembershipSummary,
} from "@/features/organizations/staff-eligibility";

export type OrganizationOption = z.infer<typeof OrganizationOptionSchema>;
export type StaffRole = z.infer<typeof StaffRoleSchema>;
