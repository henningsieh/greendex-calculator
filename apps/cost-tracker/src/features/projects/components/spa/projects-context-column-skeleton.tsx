import { ProjectListRowsSkeleton } from "@/features/projects/components/spa/project-context-list-skeleton";
import { COLUMN_CLASS } from "@/features/projects/components/spa/projects-context-column";

/** Same column width and header/search/row heights as ProjectsContextColumn. */
export function ProjectsContextColumnSkeleton() {
  return (
    <div
      aria-hidden="true"
      data-shell-region="context"
      data-testid="projects-context-skeleton"
      className={COLUMN_CLASS}
    >
      <div className="flex h-14 shrink-0 items-center gap-2 px-4">
        <span className="size-4 rounded-sm bg-muted motion-safe:animate-pulse" />
        <span className="h-4 w-24 rounded-sm bg-muted motion-safe:animate-pulse" />
      </div>
      <div className="space-y-2 px-3 pb-3">
        <span className="block h-8 rounded-lg bg-muted motion-safe:animate-pulse" />
        <span className="block h-6 w-40 rounded-lg bg-muted motion-safe:animate-pulse" />
      </div>
      <div className="px-2 pt-2">
        <ProjectListRowsSkeleton rows={3} />
      </div>
    </div>
  );
}
