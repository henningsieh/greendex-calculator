export function OrganizerCandidatesSkeleton() {
  return (
    <div
      aria-hidden
      className="space-y-3 border-t border-border pt-3 motion-safe:animate-pulse"
    >
      <div className="h-9 rounded-lg bg-muted" />
      <div className="flex items-center justify-between gap-3">
        <div className="flex-1 space-y-1">
          <div className="h-4 w-1/2 rounded-sm bg-muted" />
          <div className="h-3 w-3/4 rounded-sm bg-muted" />
        </div>
        <div className="h-9 w-20 rounded-lg bg-muted" />
      </div>
    </div>
  );
}
