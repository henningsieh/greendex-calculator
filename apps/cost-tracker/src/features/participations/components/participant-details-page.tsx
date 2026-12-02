import { ParticipantDetailsSection } from "@/features/participations/components/participant-details-section";
import { hasOrganizationMembership } from "@/lib/session";

export default async function ParticipantDetailsPage({
  params,
}: {
  params: Promise<{ partnershipId: string; participationId: string }>;
}) {
  if (!(await hasOrganizationMembership())) return null;

  return <ParticipantDetailsSection params={params} />;
}
