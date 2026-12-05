"use client";

import { useTranslations } from "@greendex/i18n/client";

import { LoadingRegion } from "@/components/loading-skeletons";
import { ClaimReviewQueueRefreshFrame } from "@/features/claims/components/claim-review-queue-control-frames";
import { ClaimReviewQueueFiltersLoading } from "@/features/claims/components/claim-review-queue-filters-loading";
import { ClaimReviewQueueHeading } from "@/features/claims/components/claim-review-queue-heading";

export function ClaimReviewQueueLoadingContent() {
  return (
    <section className="flex min-w-0 flex-col gap-4">
      <ClaimReviewQueueHeading />

      <ClaimReviewQueueFiltersLoading />

      <ClaimReviewQueueRefreshFrame />
    </section>
  );
}

/** Section fallback for the Claims queue boundary. */
export function ClaimReviewQueueLoading() {
  const t = useTranslations("claims");
  return (
    <LoadingRegion label={t("loading.submitted")}>
      <ClaimReviewQueueLoadingContent />
    </LoadingRegion>
  );
}
