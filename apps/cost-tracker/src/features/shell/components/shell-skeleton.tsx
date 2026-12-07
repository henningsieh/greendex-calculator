import { StarWreath } from "@/components/brand/star-wreath";

/**
 * First-paint frame with the same column widths as the shell, so the header and
 * the work area do not shift when the destination column streams in.
 */
export function ShellSkeleton() {
  return (
    <div className="flex h-svh w-full overflow-hidden bg-background text-foreground">
      <div
        aria-hidden="true"
        className="flex w-16 shrink-0 flex-col items-center gap-3 border-r border-border py-4"
      >
        <span className="flex size-10 items-center justify-center rounded-xl">
          <StarWreath size={26} />
        </span>
        <div className="flex flex-1 flex-col items-center gap-1.5">
          {Array.from({ length: 5 }, function (_, index) {
            return (
              <span
                key={index}
                className="size-11 rounded-xl bg-muted"
                data-testid="shell-skeleton-destination"
              />
            );
          })}
        </div>
      </div>
      <div aria-hidden="true" className="flex min-w-0 flex-1">
        <div className="min-w-0 flex-1" />
      </div>
    </div>
  );
}
