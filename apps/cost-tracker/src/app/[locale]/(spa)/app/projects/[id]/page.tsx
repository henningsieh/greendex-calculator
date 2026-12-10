import { ProjectDetail } from "@/features/projects/components/spa/project-detail";
import { ProjectDetailSkeleton } from "@/features/projects/components/spa/project-detail-skeleton";
import { AsyncRegion } from "@/ui-sdk/async-region";

/**
 * Synchronous on purpose. On a client navigation only what lies below the
 * shared layout re-renders, so the boundary that makes this route instant must
 * live here, not in the shell layout.
 */
export default function ProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <AsyncRegion fallback={<ProjectDetailSkeleton />}>
      <ProjectDetail params={params} />
    </AsyncRegion>
  );
}
