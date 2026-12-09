import { Suspense } from "react";

import {
  ProjectDetail,
  ProjectDetailSkeleton,
} from "@/features/projects/components/spa/project-detail";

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
    <Suspense fallback={<ProjectDetailSkeleton />}>
      <ProjectDetail params={params} />
    </Suspense>
  );
}
