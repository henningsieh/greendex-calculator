import { NoProjectSelected } from "@/features/projects/components/spa/no-project-selected";
import { NoProjectSelectedSkeleton } from "@/features/projects/components/spa/no-project-selected-skeleton";
import { AsyncRegion } from "@/ui-sdk/async-region";

/**
 * The panel for `/app/projects`. A page of its own, because a parallel slot
 * without a match for the URL keeps showing its previous content on a soft
 * navigation — the panel must never display the Project that was open before.
 */
export default function ProjectsPanelIndexPage() {
  return (
    <AsyncRegion fallback={<NoProjectSelectedSkeleton />}>
      <NoProjectSelected />
    </AsyncRegion>
  );
}
