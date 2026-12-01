import { PROJECT_PARTICIPATION_CREATE } from "@greendex/auth/project-authorization";
import { getTranslations } from "@greendex/i18n/server";
import { headers } from "next/headers";
import { Suspense } from "react";

import { RouteTransition } from "@/components/view-transition-boundaries";
import { PartnershipParticipantsSkeleton } from "@/features/participations/components/loading-skeletons";
import { ParticipantCoordinationFrame } from "@/features/participations/components/participant-coordination-frame";
import { PartnershipParticipantsSection } from "@/features/participations/components/partnership-participants-section";
import { hasCostTrackerPermissions } from "@/lib/orpc/middleware";
import { orpcQuery } from "@/lib/orpc/orpc";
import { getSession, hasOrganizationMembership } from "@/lib/session";
import {
  getQueryClient,
  swallowPrefetchError,
} from "@/lib/tanstack-react-query/hydration";

export default async function PartnershipParticipantsPage({
  params,
}: {
  params: Promise<{ partnershipId: string }>;
}) {
  if (!(await hasOrganizationMembership())) return null;

  const { partnershipId } = await params;
  const queryClient = getQueryClient();
  const [scope, session] = await Promise.all([
    queryClient
      .query(
        orpcQuery.projectPartnerships.getScope.queryOptions({
          input: { partnershipId },
          meta: { costTrackerORPC: true },
        }),
      )
      .catch(swallowPrefetchError),
    getSession(),
  ]);
  const t = await getTranslations("participations.app");
  const project =
    scope &&
    (await queryClient
      .query(
        orpcQuery.projects.get.queryOptions({
          input: { projectId: scope.projectId },
          meta: { costTrackerORPC: true },
        }),
      )
      .catch(swallowPrefetchError));
  const partnerProject =
    project?.relationship === "partner" &&
    project.id === scope?.projectId &&
    project.partnership.id === partnershipId
      ? project
      : undefined;
  const organizationId = session?.session.activeOrganizationId;
  const canCreate =
    partnerProject && organizationId && session?.user.id
      ? await headers()
          .then((h) => hasCostTrackerPermissions(h, PROJECT_PARTICIPATION_CREATE))
          .catch(() => false)
      : false;

  return (
    <RouteTransition>
      <ParticipantCoordinationFrame
        context={
          partnerProject
            ? {
                projectId: partnerProject.id,
                partnershipId,
                relationship: "partner",
              }
            : undefined
        }
        description={t("coordinateDescription")}
        action={
          canCreate && partnerProject && organizationId && session?.user.id
            ? {
                userId: session.user.id,
                organizationId,
                archived: partnerProject.archived,
              }
            : undefined
        }
      >
        <Suspense fallback={<PartnershipParticipantsSkeleton />}>
          <PartnershipParticipantsSection
            partnershipId={partnershipId}
            project={partnerProject}
          />
        </Suspense>
      </ParticipantCoordinationFrame>
    </RouteTransition>
  );
}
