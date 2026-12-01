import { Suspense } from "react";

import { HostedParticipantsSection } from "@/features/participations/components/hosted-participants-section";
import { HostedParticipantsSkeleton } from "@/features/participations/components/loading-skeletons";
import { hasOrganizationMembership } from "@/lib/session";

export default async function HostedParticipantsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  if (!(await hasOrganizationMembership())) return null;

  return (
    <Suspense fallback={<HostedParticipantsSkeleton />}>
      <HostedParticipantsSection params={params} />
    </Suspense>
  );
}
