import { Suspense } from "react";

import {
  NoProjectSelected,
  NoProjectSelectedSkeleton,
} from "@/features/projects/components/spa/no-project-selected";

/**
 * The panel for `/app/projects`. A page of its own, because a parallel slot
 * without a match for the URL keeps showing its previous content on a soft
 * navigation — the panel must never display the Project that was open before.
 */
export default function ProjectsPanelIndexPage() {
  return (
    <Suspense fallback={<NoProjectSelectedSkeleton />}>
      <NoProjectSelected />
    </Suspense>
  );
}
