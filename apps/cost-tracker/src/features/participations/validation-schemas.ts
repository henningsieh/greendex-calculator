import { EU_COUNTRY_CODES } from "@greendex/config/eu-countries";
import {
  IDENTIFIER_MAX_LENGTH,
  duplicateReviewTasksTable,
  participantJourneysTable,
  projectParticipantsTable,
} from "@greendex/database/schema";
import { createSelectSchema } from "drizzle-zod";
import { z } from "zod";

import { ProjectPartnershipIdSchema } from "@/features/partnerships/validation-schemas";
import { UserIdSchema } from "@/features/user-settings/validation-schemas";

export const ProjectParticipationIdSchema = createSelectSchema(
  projectParticipantsTable,
)
  .shape.id.trim()
  .min(1)
  .max(IDENTIFIER_MAX_LENGTH);

export const ReviewTaskIdSchema = createSelectSchema(duplicateReviewTasksTable)
  .shape.id.trim()
  .min(1)
  .max(IDENTIFIER_MAX_LENGTH);

const journeyColumns = createSelectSchema(participantJourneysTable);

// numeric(12, 2) stores at most ten integer digits plus two decimals.
export const ErasmusDistanceKmSchema = z
  .string({ error: "journeyDistanceRequired" })
  .pipe(
    journeyColumns.shape.erasmusDistanceKm
      .regex(/^\d{1,10}(?:\.\d{1,2})?$/, "journeyDistanceRequired")
      .refine((value) => Number(value) > 0, "journeyDistanceRequired"),
  );

export const JourneyInputSchema = z.object({
  partnershipId: ProjectPartnershipIdSchema,
  projectParticipantId: ProjectParticipationIdSchema,
  origin: z
    .string({ error: "journeyOriginRequired" })
    .pipe(journeyColumns.shape.origin.trim().min(1, "journeyOriginRequired")),
  destination: z
    .string({ error: "journeyDestinationRequired" })
    .pipe(
      journeyColumns.shape.destination
        .trim()
        .min(1, "journeyDestinationRequired"),
    ),
  tripType: z.enum(journeyColumns.shape.tripType.options, {
    error: "journeyTripTypeRequired",
  }),
  erasmusDistanceKm: ErasmusDistanceKmSchema,
});

export const ParticipationScopeInputSchema = z.object({
  partnershipId: ProjectPartnershipIdSchema,
});

export const ParticipationRowInputSchema = ParticipationScopeInputSchema.extend({
  id: ProjectParticipationIdSchema,
});

export const ReviewTaskInputSchema = ParticipationScopeInputSchema.extend({
  id: ReviewTaskIdSchema,
});

export const ParticipationDetailInputSchema =
  ParticipationScopeInputSchema.extend({
    id: ProjectParticipationIdSchema.optional(),
  });

export const ParticipationUserSearchInputSchema =
  ParticipationScopeInputSchema.extend({
    search: z.string().trim().min(1).max(128),
  });

export const AddParticipationUserInputSchema =
  ParticipationScopeInputSchema.extend({ userId: UserIdSchema });

export const SetParticipationCountryInputSchema =
  ParticipationRowInputSchema.extend({
    country: z.enum(EU_COUNTRY_CODES).nullable(),
  });

export const ResolveDuplicateReviewInputSchema = ReviewTaskInputSchema.extend({
  decision: z.enum(["same_person", "distinct_persons", "dismiss"]),
  survivorParticipationId: ProjectParticipationIdSchema,
});
