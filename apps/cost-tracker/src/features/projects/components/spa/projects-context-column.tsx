import { getTranslations } from "@greendex/i18n/server";

import { ProjectContextList } from "@/features/projects/components/spa/project-context-list";

/**
 * Below `xl` the shortcut list has no room: it is convenience, and the middle
 * area carries the selectable list once it exists. One class keeps the column
 * and its skeleton in step.
 */
const COLUMN_CLASS =
  "hidden w-72 shrink-0 flex-col border-r border-border bg-card xl:flex";

/**
 * The Projekte destination's list as the shell's context column.
 *
 * Rendered on the server by the route's context slot, so the column survives
 * everything the middle area does — including the side panel taking its place.
 */
export async function ProjectsContextColumn() {
  const t = await getTranslations("projects");

  return (
    <div data-shell-region="context" className={COLUMN_CLASS}>
      <ProjectContextList title={t("list.label")} />
    </div>
  );
}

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
      <div className="flex flex-col gap-1 px-2 pt-2">
        {[0, 1, 2].map(function (row) {
          return (
            <div key={row} className="flex flex-col gap-1 px-2.5 py-2">
              <span className="h-4 w-32 rounded-sm bg-muted motion-safe:animate-pulse" />
              <span className="h-3 w-20 rounded-sm bg-muted motion-safe:animate-pulse" />
            </div>
          );
        })}
      </div>
    </div>
  );
}
