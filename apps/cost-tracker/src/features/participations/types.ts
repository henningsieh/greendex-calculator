import type { ProjectPartnershipId } from "@/features/partnerships/types";
import type { ProjectId } from "@/features/projects/types";

export type { HostedParticipantRow } from "@/features/participations/hosted-participant-report";

export type ParticipantTarget =
  | { projectId: ProjectId; partnershipId?: never }
  | { partnershipId: ProjectPartnershipId; projectId?: never };
