import { ProjectDataErrorBoundary } from "@/components/query-data-error-boundary";
import { ParticipantCoordination } from "@/features/participations/components/participant-coordination";
import type { PartnerParticipationProject } from "@/features/participations/components/partner-participation-project-header";
import { orpcQuery } from "@/lib/orpc/orpc";
import {
  getQueryClient,
  HydrateClient,
  swallowPrefetchError,
} from "@/lib/tanstack-react-query/hydration";

export async function PartnershipParticipantsSection({
  partnershipId,
  project,
}: {
  partnershipId: string;
  project?: PartnerParticipationProject;
}) {
  const queryClient = getQueryClient();
  await queryClient
    .query(
      orpcQuery.participations.listPartnership.queryOptions({
        input: { partnershipId },
        meta: { costTrackerORPC: true },
      }),
    )
    .catch(swallowPrefetchError);

  return (
    <HydrateClient client={queryClient}>
      <ProjectDataErrorBoundary resource="Project Participations">
        <ParticipantCoordination
          partnershipId={partnershipId}
          project={project}
        />
      </ProjectDataErrorBoundary>
    </HydrateClient>
  );
}
