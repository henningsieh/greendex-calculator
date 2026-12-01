import { Suspense } from "react";

import { PartnershipParticipantsSkeleton } from "@/features/participations/components/loading-skeletons";
import { PartnershipParticipantsSection } from "@/features/participations/components/partnership-participants-section";
import { hasOrganizationMembership } from "@/lib/session";

export default async function PartnershipParticipantsPage({
  params,
}: {
  params: Promise<{ partnershipId: string }>;
}) {
  if (!(await hasOrganizationMembership())) return null;

  return (
    <Suspense fallback={<PartnershipParticipantsSkeleton />}>
      <PartnershipParticipantsSection params={params} />
    </Suspense>
  );
}
