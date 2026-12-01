import { ProjectDataErrorBoundary } from "@/components/query-data-error-boundary";
import { HostedParticipantReport } from "@/features/participations/components/hosted-participant-report";
import { orpcQuery } from "@/lib/orpc/orpc";
import type { Outputs } from "@/lib/orpc/router";
import {
  getQueryClient,
  HydrateClient,
  swallowPrefetchError,
} from "@/lib/tanstack-react-query/hydration";

type HostedProject = Extract<
  Outputs["projects"]["get"],
  { relationship: "hosted" }
>;

export async function HostedParticipantsSection({
  projectId,
  project,
  canManagePartnerships,
}: {
  projectId: string;
  project?: HostedProject;
  canManagePartnerships: boolean;
}) {
  const queryClient = getQueryClient();
  await queryClient
    .query(
      orpcQuery.participations.listHostedReport.queryOptions({
        input: { projectId },
        meta: { costTrackerORPC: true },
      }),
    )
    .catch(swallowPrefetchError);

  return (
    <HydrateClient client={queryClient}>
      <ProjectDataErrorBoundary resource="the Hosting Participant view">
        <HostedParticipantReport
          projectId={projectId}
          project={
            project && {
              name: project.name,
              location: project.location,
              country: project.country,
              startDate: project.startDate,
              endDate: project.endDate,
              archived: project.archived,
              partnerOrganizations: project.partnerOrganizations,
            }
          }
          canManagePartnerships={canManagePartnerships}
        />
      </ProjectDataErrorBoundary>
    </HydrateClient>
  );
}
