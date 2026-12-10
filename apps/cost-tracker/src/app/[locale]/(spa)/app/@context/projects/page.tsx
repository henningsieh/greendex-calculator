import { ProjectsContextColumn } from "@/features/projects/components/spa/projects-context-column";
import { ProjectsContextColumnSkeleton } from "@/features/projects/components/spa/projects-context-column-skeleton";
import { AsyncRegion } from "@/ui-sdk/async-region";

/** Synchronous slot: the list streams inside its own boundary. */
export default function ProjectsContextPage() {
  return (
    <AsyncRegion fallback={<ProjectsContextColumnSkeleton />}>
      <ProjectsContextColumn />
    </AsyncRegion>
  );
}
