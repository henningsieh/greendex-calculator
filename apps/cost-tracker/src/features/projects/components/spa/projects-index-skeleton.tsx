import { BOX_CLASS } from "@/features/projects/components/spa/projects-index";

/** Same box, icon tile and line height as ProjectsIndex. */
export function ProjectsIndexSkeleton() {
  return (
    <div aria-hidden="true" className={BOX_CLASS}>
      <div className="flex max-w-sm flex-col items-center gap-3">
        <span className="size-12 rounded-2xl bg-muted motion-safe:animate-pulse" />
        <span className="h-4 w-52 rounded-sm bg-muted motion-safe:animate-pulse" />
      </div>
    </div>
  );
}
