import { resolveClaimQueuePageAccess } from "@/features/claims/queue-page-access.server";
import { DestinationPlaceholder } from "@/features/shell/components/spa/destination-placeholder";
import { DestinationPlaceholderSkeleton } from "@/features/shell/components/spa/destination-placeholder-skeleton";
import { AsyncRegion } from "@/ui-sdk/async-region";

export default function ClaimReviewsPage() {
  return (
    <AsyncRegion recovery="server" fallback={<DestinationPlaceholderSkeleton />}>
      <ClaimReviews />
    </AsyncRegion>
  );
}
async function ClaimReviews() {
  if (!(await resolveClaimQueuePageAccess())) return null;

  return (
    <div className="h-full" data-testid="claim-reviews-placeholder">
      <DestinationPlaceholder labelKey="nav.claimReviews" />
    </div>
  );
}
