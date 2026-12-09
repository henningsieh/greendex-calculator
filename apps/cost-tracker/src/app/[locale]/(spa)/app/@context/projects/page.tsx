import { Suspense } from "react";

import {
  ProjectsContextColumn,
  ProjectsContextColumnSkeleton,
} from "@/features/projects/components/spa/projects-context-column";

/** Synchronous slot: the list streams inside its own boundary. */
export default function ProjectsContextPage() {
  return (
    <Suspense fallback={<ProjectsContextColumnSkeleton />}>
      <ProjectsContextColumn />
    </Suspense>
  );
}
