import { ClaimReviewsSlot } from "@/features/claims/components/spa/claim-reviews-slot";

export default function ClaimReviewContextPage({
  params,
}: {
  params: Promise<{ partnershipId: string }>;
}) {
  return <ClaimReviewsSlot slot="context" params={params} />;
}
