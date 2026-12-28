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
      data-value={value}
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
 * Readable figures, three per row: the Hosting side's Project lifecycle above,
 * the Partner side and the Claim queue below. Unread scopes are omitted rather
 * than rendered as a zero.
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
  hostedTotal: number | null;
  hostedOpen: number | null;
  hostedReady: number | null;
  partnerTotal: number | null;
  partnerOpen: number | null;
  claimsToReview: number | null;
}) {
  const t = useTranslations("projects");
  const cards = [
    hostedTotal === null
      ? null
      : {
          testId: "spa-stat-hosted-total",
          value: String(hostedTotal),
          label: t("dashboard.total"),
        },
    hostedOpen === null
      ? null
      : {
          testId: "spa-stat-hosted-open",
          value: String(hostedOpen),
          label: t("list.status.open"),
        },
    hostedReady === null
      ? null
      : {
          testId: "spa-stat-hosted-ready",
          value: String(hostedReady),
          label: t("list.status.ready"),
        },
    partnerTotal === null
      ? null
      : {
          testId: "spa-stat-partner-total",
          value: String(partnerTotal),
          label: t("dashboard.partnerProjects"),
        },
    partnerOpen === null
      ? null
      : {
          testId: "spa-stat-partner-open",
          value: String(partnerOpen),
          label: t("dashboard.partnerOpen"),
        },
    claimsToReview === null
      ? null
      : {
          testId: "spa-stat-claims-to-review",
          value: String(claimsToReview),
          label: t("dashboard.claimsToReview"),
        },
  ].filter((card) => card !== null);

  if (cards.length === 0) return null;
  return (
    <section
      aria-label={t("dashboard.totals")}
      className="grid min-h-65 grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3"
    >
      {cards.map((card) => (
        <StatCard
          key={card.testId}
          testId={card.testId}
          value={card.value}
          label={card.label}
        />
      ))}
    </section>
  );
}
