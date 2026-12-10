import { ProjectsIndex } from "@/features/projects/components/spa/projects-index";
import { ProjectsIndexSkeleton } from "@/features/projects/components/spa/projects-index-skeleton";
import { AsyncRegion } from "@/ui-sdk/async-region";

/** Synchronous shell; the hint streams inside its own boundary. */
export default function ProjectsIndexPage() {
  return (
    <AsyncRegion fallback={<ProjectsIndexSkeleton />}>
      <ProjectsIndex />
    </AsyncRegion>
  );
}
