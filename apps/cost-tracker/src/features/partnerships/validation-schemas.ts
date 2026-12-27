import { LANGUAGE_CODES } from "@greendex/config/languages";
import {
  IDENTIFIER_MAX_LENGTH,
  groupOrganizerInvitationsTable,
  organization,
  partnerOrganizationSetupLinksTable,
  projectPartnerOrganizationsTable,
} from "@greendex/database/schema";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod";

import {
  OrganizationIdSchema,
  OrganizationSettingsSchema,
} from "@/features/organizations/validation-schemas";
import { ProjectStatusSchema } from "@/features/projects/types";
import { ProjectIdSchema } from "@/features/projects/validation-schemas";
import { UserIdSchema } from "@/features/user-settings/validation-schemas";

const ProjectPartnershipSelectSchema = createSelectSchema(
  projectPartnerOrganizationsTable,
);

export const SetupLinkEmailSchema = z
  .email({
    error: (issue) => (issue.input === "" ? "emailRequired" : "emailInvalid"),
  })
  .transform((value) => value.toLowerCase());

export const CreateSetupLinkInputSchema = z.object({
  projectId: ProjectIdSchema,
  recipientEmail: SetupLinkEmailSchema,
});

const ProjectPartnershipInsertSchema = createInsertSchema(
  projectPartnerOrganizationsTable,
);
export const ProjectPartnershipSchema = z.object({
  id: ProjectPartnershipSelectSchema.shape.id,
  projectId: ProjectPartnershipSelectSchema.shape.projectId,
  projectName: z.string(),
  organizationId: ProjectPartnershipSelectSchema.shape.organizationId,
  organizationName: z.string(),
  // The assignment time is the partnership row's creation time.
  assignedAt: ProjectPartnershipSelectSchema.shape.createdAt,
  updatedAt: ProjectPartnershipSelectSchema.shape.updatedAt,
});

export const ListedProjectPartnershipSchema = ProjectPartnershipSchema.extend({
  costTrackerArchived: z.boolean(),
  organizationCountry: OrganizationSettingsSchema.shape.country,
  projectStatus: ProjectStatusSchema,
});

export const AssignProjectPartnershipInputSchema =
  ProjectPartnershipInsertSchema.pick({
    projectId: true,
    organizationId: true,
  }).safeExtend({
    projectId: ProjectIdSchema,
    organizationId: createSelectSchema(organization)
      .shape.id.trim()
      .min(1, "organizationIdRequired")
      .max(IDENTIFIER_MAX_LENGTH, "organizationIdTooLong"),
  });

export const ProjectPartnershipIdSchema = ProjectPartnershipSelectSchema.shape.id
  .trim()
  .min(1)
  .max(IDENTIFIER_MAX_LENGTH);

export const PartnershipScopeInputSchema = z.object({
  partnershipId: ProjectPartnershipIdSchema,
});

export const PartnershipScopeSchema = z.object({
  projectId: ProjectPartnershipSchema.shape.projectId,
});

export const RemoveProjectPartnershipInputSchema =
  ProjectPartnershipSelectSchema.pick({ id: true }).safeExtend({
    id: ProjectPartnershipIdSchema,
  });

export const RemoveProjectPartnershipResultSchema = z.object({
  id: ProjectPartnershipSelectSchema.shape.id,
  removed: z.literal(true),
});

export const SetupLinkIdSchema = createSelectSchema(
  partnerOrganizationSetupLinksTable,
)
  .shape.id.trim()
  .min(1)
  .max(IDENTIFIER_MAX_LENGTH);

export const PartnerCoordinatorInputSchema = z.object({
  partnershipId: ProjectPartnershipIdSchema,
  userId: UserIdSchema,
});

export const DisableSetupLinkInputSchema = z.object({ id: SetupLinkIdSchema });

export const PartnershipWorkspaceInputSchema = PartnershipScopeInputSchema.extend(
  { review: z.boolean() },
);

export const SetupLinkRedemptionInputSchema = z.object({
  id: SetupLinkIdSchema,
  secret: z.string().min(1),
});

export const CompleteSetupLinkInputSchema = SetupLinkRedemptionInputSchema.extend(
  { organizationId: OrganizationIdSchema },
);

const GroupOrganizerInvitationSelectSchema = createSelectSchema(
  groupOrganizerInvitationsTable,
);

export const GROUP_ORGANIZER_INVITATION_EMAIL_MAX_LENGTH = 254;
const InvitationDeliveryLocaleSchema = z.enum(LANGUAGE_CODES);

export const GroupOrganizerInvitationIssueInputSchema =
  PartnershipScopeInputSchema.extend({
    email: z
      .string()
      .trim()
      .toLowerCase()
      .pipe(z.email().max(GROUP_ORGANIZER_INVITATION_EMAIL_MAX_LENGTH)),
    locale: InvitationDeliveryLocaleSchema,
  });
export const GroupOrganizerInvitationIdentitySchema = z.object({
  invitationId: GroupOrganizerInvitationSelectSchema.shape.id.regex(
    /^[a-zA-Z0-9_-]{1,128}$/,
  ),
});
export const GroupOrganizerInvitationResendInputSchema =
  GroupOrganizerInvitationIdentitySchema.extend({
    locale: InvitationDeliveryLocaleSchema,
  });
export const GroupOrganizerInvitationSecretSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{43}$/);
export const GroupOrganizerInvitationAcceptInputSchema =
  GroupOrganizerInvitationIdentitySchema.extend({
    secret: GroupOrganizerInvitationSecretSchema,
  });
export const GroupOrganizerInvitationSummarySchema =
  GroupOrganizerInvitationSelectSchema.pick({
    id: true,
    email: true,
    status: true,
    issuedAt: true,
    expiresAt: true,
  });
export const GroupOrganizerInvitationDeliverySchema =
  GroupOrganizerInvitationSummarySchema.extend({
    delivery: z.enum(["sent", "failed"]),
  });
