import { ProjectPanel } from "@/features/projects/components/spa/project-panel";
import { ProjectPanelSkeleton } from "@/features/projects/components/spa/project-panel-skeleton";
import { AsyncRegion } from "@/ui-sdk/async-region";

/**
 * The side panel's own boundary, for the same reason as the page: the shell's
 * Suspense sits above the re-render scope of a client navigation.
 */
export default function ProjectPanelPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <AsyncRegion fallback={<ProjectPanelSkeleton />}>
      <ProjectPanel params={params} />
    </AsyncRegion>
  );
}
