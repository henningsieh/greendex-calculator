export function NoProjectSelectedSkeleton() {
  return (
    <div
      aria-hidden
      className="flex flex-col items-center gap-3 pt-18 motion-safe:animate-pulse"
    >
      <span className="size-14 rounded-2xl bg-muted" />
      <span className="h-5 w-36 rounded-sm bg-muted" />
      <span className="h-4 w-3/4 rounded-sm bg-muted" />
    </div>
  );
}
