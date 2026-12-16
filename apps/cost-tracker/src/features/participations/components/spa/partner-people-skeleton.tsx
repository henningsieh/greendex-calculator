export function PartnerPeopleSkeleton() {
  return (
    <div
      data-testid="partner-people-skeleton"
      aria-hidden
      className="space-y-4 motion-safe:animate-pulse"
    >
      <div className="h-9 rounded-lg bg-muted" />
      <div className="h-10 rounded-lg bg-muted" />
      <div className="h-10 rounded-lg bg-muted" />
      <div className="h-10 rounded-lg bg-muted" />
    </div>
  );
}

export function PartnerManagementSkeleton() {
  return (
    <div
      data-testid="partner-management-skeleton"
      aria-hidden
      className="divide-y divide-border motion-safe:animate-pulse"
    >
      {["w-28", "w-36", "w-24"].map((width) => (
        <div key={width} className="flex items-center gap-2 py-4">
          <div className="size-4 rounded-sm bg-muted" />
          <div className={`h-3 rounded-sm bg-muted ${width}`} />
        </div>
      ))}
    </div>
  );
}
