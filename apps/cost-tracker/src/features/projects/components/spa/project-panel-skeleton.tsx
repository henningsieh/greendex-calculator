/** Same rows and heights as ProjectPanel; no copy, no translation. */
export function ProjectPanelSkeleton() {
  return (
    <div
      aria-hidden="true"
      data-testid="project-panel-skeleton"
      className="flex flex-col gap-1.5"
    >
      {[0, 1, 2].map(function (row) {
        return (
          <div key={row} className="flex items-center gap-2.5 px-1 py-1.5">
            <span className="size-7 shrink-0 rounded-md bg-muted motion-safe:animate-pulse" />
            <span className="h-4 flex-1 rounded-sm bg-muted motion-safe:animate-pulse" />
            <span className="h-4 w-6 rounded-sm bg-muted motion-safe:animate-pulse" />
          </div>
        );
      })}
    </div>
  );
}
