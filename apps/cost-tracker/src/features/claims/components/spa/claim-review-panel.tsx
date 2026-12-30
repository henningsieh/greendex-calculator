"use client";

import { useTranslations } from "@greendex/i18n/client";

export function ClaimReviewPanel({ partnershipId }: { partnershipId: string }) {
  const t = useTranslations("claims.review");
  return (
    <div
      data-testid="claim-review-panel-placeholder"
      data-partnership-id={partnershipId}
      className="space-y-2"
    >
      <h2 className="text-base font-semibold">{t("title")}</h2>
    </div>
  );
}
