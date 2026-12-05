import { EU_COUNTRY_CODES } from "@greendex/config/eu-countries";
import {
  IDENTIFIER_MAX_LENGTH,
  participantEntryTokensTable,
} from "@greendex/database/schema";
import { createSelectSchema } from "drizzle-zod";
import { z } from "zod";

import { NormalizedEmailSchema } from "@/features/organizations/validation-schemas";
import { ProjectPartnershipIdSchema } from "@/features/partnerships/validation-schemas";

const tokenColumns = createSelectSchema(participantEntryTokensTable);
const partnershipId = tokenColumns.shape.partnershipId
  .min(1)
  .max(IDENTIFIER_MAX_LENGTH);
const invitationId = tokenColumns.shape.id.min(1).max(IDENTIFIER_MAX_LENGTH);

export const ParticipantInvitationEmailInputSchema = z.object({
  partnershipId,
  email: NormalizedEmailSchema,
});
export const SetParticipantInvitationOpenInputSchema = z.object({
  invitationId,
  open: z.boolean(),
});
export const CreateParticipantRegistrationLinkInputSchema = z.object({
  partnershipId,
});
export const SetParticipantRegistrationLinkOpenInputSchema = z.object({
  id: invitationId,
  open: z.boolean(),
});
export const OnboardingProgressInputSchema = z.object({
  partnershipId: ProjectPartnershipIdSchema,
});

const MIN_REQUIRED_LENGTH = 1;

const MAX_FULL_NAME_LENGTH = 200;

export const ParticipantProfileInputSchema = z.object({
  fullName: z.string().trim().min(MIN_REQUIRED_LENGTH).max(MAX_FULL_NAME_LENGTH),
});

const ParticipantJoinProfileInputSchema = ParticipantProfileInputSchema.extend({
  // EU country from the participation questionnaire. Stored on the Project
  // Participation, never on the User profile (docs/domain-behavior.md).
  country: z.enum(EU_COUNTRY_CODES),
});

export const ParticipantAgreementInputSchema = z.object({
  accepted: z.literal(true),
});

export const ParticipantJoinInputSchema = z.object({
  profile: ParticipantJoinProfileInputSchema,
  agreement: ParticipantAgreementInputSchema,
  source: z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("link"),
      id: invitationId,
      secret: z.string().min(MIN_REQUIRED_LENGTH),
    }),
    z.object({
      kind: z.literal("invitation"),
      invitationId,
      secret: z.string().min(MIN_REQUIRED_LENGTH),
    }),
  ]),
});
