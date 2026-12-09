import { Suspense } from "react";

import {
  ProjectsIndex,
  ProjectsIndexSkeleton,
} from "@/features/projects/components/spa/projects-index";

/** Synchronous shell; the hint streams inside its own boundary. */
export default function ProjectsIndexPage() {
  return (
    <Suspense fallback={<ProjectsIndexSkeleton />}>
      <ProjectsIndex />
    </Suspense>
  );
}
