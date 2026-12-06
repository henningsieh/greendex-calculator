import { ParticipantsLink } from "@/features/participations/components/participants-link";
import type { ParticipantTarget } from "@/features/participations/types";
import type { ProjectListRow } from "@/features/projects/types";

export function ProjectRegisterParticipantsLink({
  row,
  card = false,
}: {
  row: ProjectListRow;
  card?: boolean;
}) {
  const target: ParticipantTarget =
    "partnershipId" in row
      ? { partnershipId: row.partnershipId }
      : { projectId: row.id };

  return (
    <ParticipantsLink
      {...target}
      density="compact"
      testId={`project-participants-${row.id}${card ? "-card" : ""}`}
    />
  );
}
