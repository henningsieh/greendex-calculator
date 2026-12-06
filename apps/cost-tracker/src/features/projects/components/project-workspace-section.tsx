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
  // optional grant after the Project read. A Hosted Project can reopen in
  // place, so keep the grant available while archived; the card still hides
  // its actions until the refetched Project is active.
  const partnershipPermission =
    project?.relationship === "hosted" ? canManagePartnerships("create") : false;
  if (typeof partnershipPermission !== "boolean") {
    // The archived card does not mount the consuming boundary yet.
    void partnershipPermission.catch(() => undefined);
  }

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
