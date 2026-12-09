import { Suspense } from "react";

import {
  ProjectPanel,
  ProjectPanelSkeleton,
} from "@/features/projects/components/spa/project-panel";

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
    <Suspense fallback={<ProjectPanelSkeleton />}>
      <ProjectPanel params={params} />
    </Suspense>
  );
}
