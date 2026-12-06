import { ProjectDataErrorBoundary } from "@/components/query-data-error-boundary";
import { canManagePartnerships } from "@/features/partnerships/management-access";
import { ProjectWorkspace } from "@/features/projects/components/project-workspace";
import { orpcQuery } from "@/lib/orpc/orpc";
import {
  getQueryClient,
  HydrateClient,
  swallowPrefetchError,
} from "@/lib/tanstack-react-query/hydration";

export async function ProjectWorkspaceSection({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const queryClient = getQueryClient();
  const project = await queryClient
    .query(
      orpcQuery.projects.get.queryOptions({
        input: { projectId: id },
        meta: { costTrackerORPC: true },
      }),
    )
    .catch(swallowPrefetchError);
  // Presentation-only: the dialogs re-enforce on every call. Start the
  // optional grant after the Project read, and only when its card can use it.
  const partnershipPermission =
    project?.relationship === "hosted" && !project.archived
      ? canManagePartnerships("create")
      : false;

  return (
    <HydrateClient client={queryClient}>
      <ProjectDataErrorBoundary resource="this Project">
        <ProjectWorkspace
          canManagePartnerships={partnershipPermission}
          projectId={id}
        />
      </ProjectDataErrorBoundary>
    </HydrateClient>
  );
}
