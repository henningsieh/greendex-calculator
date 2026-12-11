const BAR = "bg-muted motion-safe:animate-pulse";

/**
 * Six cards, three per row, in the boxes the resolved figures use: the Hosting
 * lifecycle above, the Partner side below.
 */
export function DataViewSkeleton() {
  return (
    <>
      <section
        aria-hidden="true"
        data-testid="data-view-skeleton"
        className="grid min-h-65 grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3"
      >
        {["a", "b", "c", "d", "e", "f"].map(function (key) {
          return (
            <div
              key={key}
              className="h-30.5 rounded-2xl border border-border bg-card p-5 shadow-sm"
            >
              <span className={`block h-9 w-12 rounded-sm ${BAR}`} />
              <span className={`mt-1 block h-5 w-28 rounded-sm ${BAR}`} />
            </div>
          );
        })}
      </section>

      <div aria-hidden="true" className="flex flex-col">
        <div className="flex h-8 items-stretch gap-1 border-b border-border">
          {["overview", "projects"].map(function (key) {
            return (
              <span
                key={key}
                className="flex items-center px-4 text-sm font-medium"
              >
                <span className={`h-4 w-16 rounded-sm ${BAR}`} />
              </span>
            );
          })}
        </div>
        {/* Same 12px the resolved tab panel puts above its content. */}
        <div className="mt-3 grid h-56.5 gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <span className="block h-46.5 rounded-xl bg-muted motion-safe:animate-pulse" />
          </div>
          <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <span className="block h-46.5 rounded-xl bg-muted motion-safe:animate-pulse" />
          </div>
        </div>
      </div>

      <span aria-hidden="true" className={`h-4 w-64 rounded-sm ${BAR}`} />
    </>
  );
}
