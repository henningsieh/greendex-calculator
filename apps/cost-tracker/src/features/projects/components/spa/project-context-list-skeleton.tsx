/**
 * The list's own loading state: one line pair per real row, so the list does
 * not jump when the query resolves.
 */
export function ProjectListRowsSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div aria-hidden="true" data-testid="project-list-skeleton">
      {Array.from({ length: rows }, function (_, index) {
        return (
          <div key={index} className="flex flex-col gap-1 px-2.5 py-2">
            <span className="h-4 w-40 rounded-sm bg-muted motion-safe:animate-pulse" />
            <span className="h-3 w-24 rounded-sm bg-muted motion-safe:animate-pulse" />
          </div>
        );
      })}
    </div>
  );
}
