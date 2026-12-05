import { useTranslations } from "@greendex/i18n/client";

type ClaimQueueMetrics = {
  claimCount: number;
  projectCount: number;
  partnerOrganizationCount: number;
  totalClaimCount: number;
};

export function ClaimReviewQueueHeading({
  metrics,
}: {
  metrics?: ClaimQueueMetrics;
}) {
  const t = useTranslations("claims.queue");
  const claimLabel =
    metrics && metrics.claimCount !== metrics.totalClaimCount
      ? t("metrics.claimsTotal", { count: metrics.totalClaimCount })
      : t("metrics.claims");

  const items = [
    { key: "claims", label: claimLabel, value: metrics?.claimCount },
    {
      key: "projects",
      label: t("metrics.projects"),
      value: metrics?.projectCount,
    },
    {
      key: "partners",
      label: t("metrics.partners"),
      value: metrics?.partnerOrganizationCount,
    },
  ];

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <h2 className="py-2 text-base font-semibold">{t("sectionTitle")}</h2>
      <dl
        className="flex flex-wrap gap-x-6 gap-y-1"
        data-testid="claim-queue-metrics"
      >
        {items.map(({ key, label, value }) => (
          <div className="flex items-baseline gap-2 text-base" key={key}>
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-semibold tabular-nums [text-rendering:geometricPrecision]">
              {value ?? (
                <span aria-hidden="true" className="relative">
                  <span className="invisible">0</span>
                  <span
                    className="absolute inset-x-0 top-1/2 h-[1ex] -translate-y-1/2 rounded-sm bg-muted motion-safe:animate-pulse"
                    data-testid="loading-skeleton"
                  />
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
