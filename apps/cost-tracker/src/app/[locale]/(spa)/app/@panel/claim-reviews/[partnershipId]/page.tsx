import { ClaimReviewsSlot } from "@/features/claims/components/spa/claim-reviews-slot";

export default function ClaimReviewPanelPage({
  params,
}: {
  params: Promise<{ partnershipId: string }>;
}) {
  return <ClaimReviewsSlot slot="panel" params={params} />;
}
