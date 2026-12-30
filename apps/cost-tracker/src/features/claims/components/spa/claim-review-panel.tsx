"use client";

import { PROJECT_PARTICIPATION_CREATE } from "@greendex/auth/project-authorization";
import { useTranslations } from "@greendex/i18n/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { isClaimReviewable } from "@/features/claims/claim-lifecycle";
import { ClaimDecisionPanel } from "@/features/claims/components/spa/claim-decision-panel";
import { ClaimFacts } from "@/features/claims/components/spa/claim-facts";
import { ClaimHistory } from "@/features/claims/components/spa/claim-history";
import { isClaimReviewUnavailableError } from "@/features/claims/components/spa/claim-review-state";
import { ClaimReviewUnavailable } from "@/features/claims/components/spa/claim-review-unavailable";
import { ClaimPanelSkeleton } from "@/features/claims/components/spa/claim-reviews-skeleton";
import type {
  ClaimDecisionInput,
  ClaimPanelAction,
} from "@/features/claims/types";
import { useOrganizationContextState } from "@/features/organizations/organization-switch";
import { LoadError } from "@/features/participations/components/spa/panel-controls";
import { workspacePolicy } from "@/features/participations/components/spa/workspace-data";
import { useNotifications } from "@/features/shell/components/notifications";
import { authClient } from "@/lib/auth-client";
import { orpc, orpcQuery } from "@/lib/orpc/orpc";

type ReviewerFacts = {
  canReview: boolean;
  activeOrganizationId: string | null;
  userId: string;
};

type ReadyOrganization = {
  organizationId: string;
  userId: string;
  role: string | null;
} | null;

function hasScopeMismatch(reviewer: ReviewerFacts, ready: ReadyOrganization) {
  if (!reviewer.canReview || !reviewer.activeOrganizationId) return true;
  return (
    ready !== null &&
    (ready.organizationId !== reviewer.activeOrganizationId ||
      ready.userId !== reviewer.userId)
  );
}

export function ClaimReviewPanel({ partnershipId }: { partnershipId: string }) {
  const t = useTranslations("claims.review");
  const client = useQueryClient();
  const notifications = useNotifications();
  const organization = useOrganizationContextState({
    allowBackgroundRefetch: true,
  });
  const options = {
    input: { partnershipId },
    ...workspacePolicy,
  } as const;
  const draft = useQuery(orpcQuery.claims.getDraft.queryOptions(options));
  const details = useQuery(
    orpcQuery.claims.getReviewDetails.queryOptions(options),
  );
  const history = useQuery(orpcQuery.claims.getHistory.queryOptions(options));
  const reviewer = useQuery({
    ...orpcQuery.claims.reviewerAccess.queryOptions(options),
    refetchInterval: workspacePolicy.staleTime,
  });

  async function decide(action: ClaimPanelAction, input: ClaimDecisionInput) {
    switch (action) {
      case "requestCorrection":
        await orpc.claims.requestCorrection({
          partnershipId,
          reason: input.reason,
        });
        break;
      case "approve":
        await orpc.claims.approve({ partnershipId });
        break;
      case "reject":
        await orpc.claims.reject({ partnershipId, reason: input.reason });
        break;
      case "reopen":
        await orpc.claims.reopen({ partnershipId });
        break;
      case "markPaid":
        await orpc.claims.markPaid({
          partnershipId,
          amountEur: input.amountEur ?? "",
        });
        break;
      case "correctPayment":
        await orpc.claims.correctPayment({
          partnershipId,
          reason: input.reason ?? "",
        });
        break;
    }
    await Promise.all(
      [
        orpcQuery.claims.getDraft,
        orpcQuery.claims.getHistory,
        orpcQuery.claims.getReviewDetails,
        orpcQuery.claims.listReviewQueue,
        orpcQuery.claims.reviewerAccess,
        orpcQuery.projectPartnerships.list,
        orpcQuery.projects.get,
        orpcQuery.projects.listHosted,
        orpcQuery.projects.listPartner,
        orpcQuery.projects.scopes,
      ].map((query) =>
        client.invalidateQueries({ queryKey: query.key({ type: "query" }) }),
      ),
    );
    notifications.show(t(`toast.${action}`));
  }

  if (organization.switchBlocked) return <ClaimPanelSkeleton />;
  const initialErrors = [draft, details, history, reviewer].filter(
    (query) => query.isLoadingError,
  );
  if (initialErrors.length) {
    const transient = initialErrors.find(
      (query) => !isClaimReviewUnavailableError(query.error),
    );
    if (transient) return <LoadError query={transient} />;
    return <ClaimReviewUnavailable testId="claim-review-panel-unavailable" />;
  }
  const claim = draft.data;
  const reviewDetails = details.data;
  const historyEvents = history.data;
  const reviewerData = reviewer.data;
  if (
    draft.isPending ||
    details.isPending ||
    history.isPending ||
    reviewer.isPending ||
    claim === undefined ||
    reviewDetails === undefined ||
    historyEvents === undefined ||
    reviewerData === undefined
  )
    return <ClaimPanelSkeleton />;
  if (reviewer.isRefetchError && isClaimReviewUnavailableError(reviewer.error))
    return <ClaimReviewUnavailable testId="claim-review-panel-unavailable" />;
  if (!claim || !isClaimReviewable(claim.status))
    return <ClaimReviewUnavailable testId="claim-review-panel-unavailable" />;

  const ready = organization.ready;
  if (hasScopeMismatch(reviewerData, ready))
    return <ClaimReviewUnavailable testId="claim-review-panel-unavailable" />;

  const role = ready?.role;
  const roleAllowed = role
    ? authClient.organization.checkRolePermission({
        role,
        permissions: PROJECT_PARTICIPATION_CREATE,
      })
    : false;
  const refreshError = [reviewer, draft, details, history].find(
    (query) => query.isRefetchError,
  );
  const canReview = Boolean(ready && roleAllowed && reviewerData.canReview);
  const correctionReason = historyEvents.findLast(
    (event) => event.eventType === "correction_requested",
  )?.reason;

  return (
    <div
      className="space-y-6"
      data-partnership-id={partnershipId}
      data-testid="claim-review-panel"
    >
      {refreshError && <LoadError query={refreshError} />}
      <ClaimDecisionPanel
        archived={reviewerData.projectArchived}
        canReview={canReview}
        correctionReason={correctionReason}
        onDecision={decide}
        partnershipId={partnershipId}
        projectName={reviewDetails.projectName}
        reimbursementAmountEur={claim.reimbursementAmountEur}
        status={claim.status}
      />
      <ClaimFacts
        claim={claim}
        details={reviewDetails}
        headingLevel={2}
        partnershipId={partnershipId}
      />
      <ClaimHistory events={historyEvents} />
    </div>
  );
}
