/** Same box and line heights as NoProjectSelected. */
export function NoProjectSelectedSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="flex flex-col gap-2 rounded-xl border border-border bg-background p-4"
    >
      <span className="size-8 rounded-lg bg-muted motion-safe:animate-pulse" />
      <span className="h-4 w-40 rounded-sm bg-muted motion-safe:animate-pulse" />
      <span className="h-4 w-52 rounded-sm bg-muted motion-safe:animate-pulse" />
    </div>
  );
}
