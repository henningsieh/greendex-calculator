import { ProjectsIndex } from "@/features/projects/components/spa/projects-index";
import { ProjectsIndexSkeleton } from "@/features/projects/components/spa/projects-index-skeleton";
import { AsyncRegion } from "@/ui-sdk/async-region";

export default function ProjectsIndexPage() {
  return (
    <AsyncRegion recovery="server" fallback={<ProjectsIndexSkeleton />}>
      <ProjectsIndex />
    </AsyncRegion>
  );
}
