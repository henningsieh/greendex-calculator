import type { z } from "zod";

import type { JourneyInputSchema } from "@/features/participations/validation-schemas";
import type { ProjectPartnershipId } from "@/features/partnerships/types";
import type { ProjectId } from "@/features/projects/types";

export type ParticipantJourneyValues = z.input<typeof JourneyInputSchema>;

export type { HostedParticipantRow } from "@/features/participations/hosted-participant-report";

export type ParticipantTarget =
  | { projectId: ProjectId; partnershipId?: never }
  | { partnershipId: ProjectPartnershipId; projectId?: never };
