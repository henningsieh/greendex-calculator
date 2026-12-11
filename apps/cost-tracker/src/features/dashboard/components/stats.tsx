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
      className="h-30.5 rounded-2xl border border-border bg-card p-5 shadow-sm"
    >
      <p className="text-3xl font-bold text-card-foreground tabular-nums">
        {value}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">{label}</p>
    </div>
  );
}

/**
 * Six figures, three per row: the Hosting side's Project lifecycle above, the
 * Partner side and the Claim queue below.
 *
 * Every label comes from the lists' own vocabulary: `list.status.*` is the one
 * place where "Abrechnung offen", "Bereit zum Archivieren" and "Archiviert" are
 * worded, and "Bereit zum Archivieren" is the settled rule, not a Claim state.
 */
export function Stats({
  hostedTotal,
  hostedOpen,
  hostedReady,
  partnerTotal,
  partnerOpen,
  claimsToReview,
}: {
  hostedTotal: number;
  hostedOpen: number;
  hostedReady: number;
  partnerTotal: number;
  partnerOpen: number;
  /** `null` when the caller has no Claim Review scope; then the card says so. */
  claimsToReview: number | null;
}) {
  const t = useTranslations("projects");

  return (
    <section
      aria-label={t("dashboard.totals")}
      className="grid min-h-65 grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3"
    >
      <StatCard
        testId="spa-stat-hosted-total"
        value={String(hostedTotal)}
        label={t("dashboard.total")}
      />
      <StatCard
        testId="spa-stat-hosted-open"
        value={String(hostedOpen)}
        label={t("list.status.open")}
      />
      <StatCard
        testId="spa-stat-hosted-ready"
        value={String(hostedReady)}
        label={t("list.status.ready")}
      />
      <StatCard
        testId="spa-stat-partner-total"
        value={String(partnerTotal)}
        label={t("dashboard.partnerProjects")}
      />
      <StatCard
        testId="spa-stat-partner-open"
        value={String(partnerOpen)}
        label={t("dashboard.partnerOpen")}
      />
      <StatCard
        testId="spa-stat-claims-to-review"
        value={claimsToReview === null ? "–" : String(claimsToReview)}
        label={t("dashboard.claimsToReview")}
      />
    </section>
  );
}
