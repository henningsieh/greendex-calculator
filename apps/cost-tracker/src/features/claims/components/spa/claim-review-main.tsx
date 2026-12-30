"use client";

import { useTranslations } from "@greendex/i18n/client";
import { useQuery } from "@tanstack/react-query";

import { ClaimFacts } from "@/features/claims/components/spa/claim-facts";
import { isClaimReviewUnavailableError } from "@/features/claims/components/spa/claim-review-state";
import { ClaimReviewUnavailable } from "@/features/claims/components/spa/claim-review-unavailable";
import { LoadError } from "@/features/participations/components/spa/panel-controls";
import { workspacePolicy } from "@/features/participations/components/spa/workspace-data";
import { WorkspaceBackLink } from "@/features/shell/components/spa/workspace-back-link";
import { orpcQuery } from "@/lib/orpc/orpc";
import { EmptyState } from "@/ui-sdk/empty-state";
import { EntityIcon } from "@/ui-sdk/entity-icon";

import { ClaimReviewsMainSkeleton } from "./claim-review-main-skeleton";
import { claimMainClass } from "./claim-reviews-skeleton";

export function ClaimReviewsIndex() {
  const t = useTranslations("claims.queue");
  return (
    <div className={claimMainClass} data-testid="claim-reviews-index">
      <EmptyState
        icon={<EntityIcon entity="claim" />}
        title={t("title")}
        description={t("description")}
      />
    </div>
  );
}

export function ClaimReviewMain({ partnershipId }: { partnershipId: string }) {
  const t = useTranslations("claims.queue");
  const details = useQuery(
    orpcQuery.claims.getReviewDetails.queryOptions({
      input: { partnershipId },
      ...workspacePolicy,
    }),
  );
  const draft = useQuery(
    orpcQuery.claims.getDraft.queryOptions({
      input: { partnershipId },
      ...workspacePolicy,
    }),
  );
  const errors = [details, draft].filter((query) => query.isError);
  const transient = errors.find(
    (query) => !isClaimReviewUnavailableError(query.error),
  );

  return (
    <div className={claimMainClass} data-testid="claim-review-main">
      <WorkspaceBackLink
        href="/app/claim-reviews"
        data-testid="claim-review-back"
      >
        {t("title")}
      </WorkspaceBackLink>
      {transient ? (
        <LoadError query={transient} />
      ) : errors.length ? (
        <ClaimReviewUnavailable testId="claim-review-main-unavailable" />
      ) : details.isPending ||
        draft.isPending ||
        details.data === undefined ||
        draft.data === undefined ? (
        <ClaimReviewsMainSkeleton />
      ) : (
        <ClaimFacts
          claim={draft.data ?? null}
          details={details.data}
          partnershipId={partnershipId}
        />
      )}
    </div>
  );
}
