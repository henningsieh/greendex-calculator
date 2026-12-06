import { ProjectDataErrorBoundary } from "@/components/query-data-error-boundary";
import { HostedParticipantReport } from "@/features/participations/components/hosted-participant-report";
import type { HostedProjectContext } from "@/features/participations/components/hosted-project-header";
import { orpcQuery } from "@/lib/orpc/orpc";
import {
  getQueryClient,
  HydrateClient,
  swallowPrefetchError,
} from "@/lib/tanstack-react-query/hydration";

export async function HostedParticipantsSection({
  projectId,
  project,
  canManagePartnerships,
}: {
  projectId: string;
  project?: HostedProjectContext;
  canManagePartnerships?: boolean | Promise<boolean>;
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
          project={project}
          canManagePartnerships={canManagePartnerships}
        />
      </ProjectDataErrorBoundary>
    </HydrateClient>
  );
}
