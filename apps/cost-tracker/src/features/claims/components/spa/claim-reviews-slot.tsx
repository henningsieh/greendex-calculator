import "server-only";
import { ORPCError } from "@orpc/server";

import { ClaimPanelEmpty } from "@/features/claims/components/spa/claim-panel-empty";
import { ClaimQueueContext } from "@/features/claims/components/spa/claim-queue-context";
import { ClaimReviewsContextSkeleton } from "@/features/claims/components/spa/claim-queue-context-skeleton";
import {
  ClaimReviewMain,
  ClaimReviewsIndex,
} from "@/features/claims/components/spa/claim-review-main";
import { ClaimReviewsMainSkeleton } from "@/features/claims/components/spa/claim-review-main-skeleton";
import { ClaimReviewPanel } from "@/features/claims/components/spa/claim-review-panel";
import { ClaimPanelSkeleton } from "@/features/claims/components/spa/claim-reviews-skeleton";
import { resolveClaimQueuePageAccess } from "@/features/claims/queue-page-access.server";
import { ErrorReason } from "@/lib/orpc/error-presentation";
import { getSession } from "@/lib/session";
import { AsyncRegion } from "@/ui-sdk/async-region";

type SlotProps = {
  slot: "context" | "main" | "panel";
  params?: Promise<{ partnershipId: string }>;
};

export function ClaimReviewsSlot({ slot, params }: SlotProps) {
  const fallback =
    slot === "context" ? (
      <ClaimReviewsContextSkeleton record={params !== undefined} />
    ) : slot === "main" ? (
      <ClaimReviewsMainSkeleton />
    ) : (
      <ClaimPanelSkeleton />
    );

  return (
    <AsyncRegion recovery="server" fallback={fallback}>
      <AuthorizedSlot slot={slot} params={params} />
    </AsyncRegion>
  );
}

async function AuthorizedSlot({ slot, params }: SlotProps) {
  let allowed = false;
  try {
    allowed = await resolveClaimQueuePageAccess();
  } catch (error) {
    if (!(error instanceof ORPCError) || error.code !== "FORBIDDEN") throw error;
  }

  if (!allowed) {
    if (slot !== "main") return null;
    return (
      <div
        data-testid="claim-reviews-denied"
        role="alert"
        className="mx-auto w-full max-w-5xl p-4 @lg:px-8 @lg:py-6"
      >
        <ErrorReason reason="ACCESS_DENIED" />
      </div>
    );
  }

  const activeOrganizationId =
    (await getSession())?.session.activeOrganizationId ?? "none";
  const partnershipId = params ? (await params).partnershipId : null;
  const scope = JSON.stringify([activeOrganizationId, partnershipId]);

  switch (slot) {
    case "context":
      return <ClaimQueueContext key={scope} partnershipId={partnershipId} />;
    case "main":
      return partnershipId ? (
        <ClaimReviewMain key={scope} partnershipId={partnershipId} />
      ) : (
        <ClaimReviewsIndex key={scope} />
      );
    case "panel":
      return partnershipId ? (
        <ClaimReviewPanel key={scope} partnershipId={partnershipId} />
      ) : (
        <ClaimPanelEmpty key={scope} />
      );
  }
}
