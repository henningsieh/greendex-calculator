import { ClaimReviewsSlot } from "@/features/claims/components/spa/claim-reviews-slot";

export default function ClaimReviewPage({
  params,
}: {
  params: Promise<{ partnershipId: string }>;
}) {
  return <ClaimReviewsSlot slot="main" params={params} />;
}
