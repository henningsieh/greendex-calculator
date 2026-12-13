export function ParticipationPlaceholderSkeleton() {
  return (
    <div
      aria-hidden
      className="flex flex-col items-center gap-2 py-10 motion-safe:animate-pulse"
    >
      <div className="mb-2 size-14 rounded-2xl bg-muted" />
      <div className="h-6 w-36 rounded-sm bg-muted" />
      <div className="h-5 w-52 rounded-sm bg-muted" />
    </div>
  );
}
