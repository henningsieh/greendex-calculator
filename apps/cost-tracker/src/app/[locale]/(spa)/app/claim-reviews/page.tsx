import { getTranslations } from "@greendex/i18n/server";

import {
  resolveSpaProjectAccess,
  visibleHostedProjectExists,
} from "@/features/projects/spa-access";
import { DestinationPlaceholder } from "@/features/shell/components/spa/destination-placeholder";
import { DestinationPlaceholderSkeleton } from "@/features/shell/components/spa/destination-placeholder-skeleton";
import { AsyncRegion } from "@/ui-sdk/async-region";
import { EmptyState } from "@/ui-sdk/empty-state";
import { EntityIcon } from "@/ui-sdk/entity-icon";

export default function ClaimReviewsPage() {
  return (
    <AsyncRegion fallback={<DestinationPlaceholderSkeleton />}>
      <ClaimReviews />
    </AsyncRegion>
  );
}
async function ClaimReviews() {
  const { staff, hosted } = await resolveSpaProjectAccess();
  if (!staff) return null;

  if (hosted && (await visibleHostedProjectExists()))
    return (
      <div className="h-full" data-testid="claim-reviews-placeholder">
        <DestinationPlaceholder labelKey="nav.claimReviews" />
      </div>
    );

  const t = await getTranslations("shell");
  return (
    <div data-testid="claim-reviews-empty" className="pt-8">
      <h1 className="text-center text-xl font-semibold">
        {t("nav.claimReviews")}
      </h1>
      <EmptyState
        icon={<EntityIcon entity="claim" />}
        title={t("claimReviews.emptyTitle")}
      />
    </div>
  );
}
