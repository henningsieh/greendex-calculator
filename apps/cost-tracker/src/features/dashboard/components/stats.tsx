"use client";

import { useTranslations } from "@greendex/i18n/client";

function StatCard({
  testId,
  value,
  label,
}: {
  testId: string;
  value: string;
  label: string;
}) {
  return (
    <div
      data-testid={testId}
      className="rounded-2xl border border-border bg-card p-5 shadow-sm"
    >
      <p className="text-3xl font-bold text-card-foreground tabular-nums">
        {value}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">{label}</p>
    </div>
  );
}

export function Stats({
  total,
  open,
  ready,
  shown,
}: {
  total: number;
  open: number;
  ready: number;
  shown: number;
}) {
  const t = useTranslations("projects.dashboard");
  return (
    <section
      aria-label={t("totals")}
      className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4"
    >
      <StatCard
        testId="spa-stat-total"
        value={String(total)}
        label={t("total")}
      />
      <StatCard testId="spa-stat-open" value={String(open)} label={t("open")} />
      <StatCard
        testId="spa-stat-ready"
        value={String(ready)}
        label={t("ready")}
      />
      <StatCard
        testId="spa-stat-shown"
        value={String(shown)}
        label={t("shown")}
      />
    </section>
  );
}
