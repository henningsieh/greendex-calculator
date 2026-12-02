import type { ReactNode } from "react";

export function ParticipationHeader({
  metrics,
  action,
}: {
  metrics: { label: string; value: ReactNode }[];
  action?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <dl className="flex flex-wrap gap-x-8 gap-y-3">
        {metrics.map(({ label, value }) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd
              className="text-sm font-medium tabular-nums"
              data-metric-value={
                typeof value === "number" || typeof value === "string"
                  ? value
                  : undefined
              }
            >
              {value}
            </dd>
          </div>
        ))}
      </dl>
      {action}
    </header>
  );
}
