export function PayoutAccountsPanelSkeleton() {
  return (
    <div
      data-testid="payout-accounts-skeleton"
      aria-hidden
      className="space-y-4 motion-safe:animate-pulse"
    >
      <div className="h-4 w-32 rounded-sm bg-muted" />
      <div className="space-y-2 rounded-xl border border-border p-3">
        <div className="h-4 w-3/4 rounded-sm bg-muted" />
        <div className="h-3 w-1/2 rounded-sm bg-muted" />
        <div className="h-3 w-1/3 rounded-sm bg-muted" />
      </div>
      <div className="space-y-2 rounded-xl border border-border p-3">
        <div className="h-4 w-2/3 rounded-sm bg-muted" />
        <div className="h-3 w-1/2 rounded-sm bg-muted" />
      </div>
      <div className="h-24 rounded-xl bg-muted" />
    </div>
  );
}
