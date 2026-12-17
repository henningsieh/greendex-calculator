export function HostPeopleSkeleton() {
  return (
    <div
      data-testid="hosted-people-skeleton"
      aria-hidden
      className="space-y-4 motion-safe:animate-pulse"
    >
      <div className="h-9 rounded-lg bg-muted" />
      <div className="h-6 rounded-lg bg-muted" />
      <div className="h-16 rounded-lg bg-muted" />
      <div className="h-16 rounded-lg bg-muted" />
    </div>
  );
}
