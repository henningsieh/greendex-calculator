import { PROJECT_PARTICIPATION_CREATE } from "@greendex/auth/project-authorization";
import { getTranslations } from "@greendex/i18n/server";
import { headers } from "next/headers";
import { unstable_rethrow } from "next/navigation";

import { PartnershipParticipantsSkeleton } from "@/features/participations/components/loading-skeletons";
import {
  ParticipantCoordinationFrame,
  ParticipantCoordinationRetry,
} from "@/features/participations/components/participant-coordination-frame";
import { PartnershipParticipantsSection } from "@/features/participations/components/partnership-participants-section";
import { hasCostTrackerPermissions } from "@/lib/orpc/middleware";
import { orpcQuery } from "@/lib/orpc/orpc";
import { isPresentationRefusal } from "@/lib/orpc/presentation-refusal";
import { getSession, hasOrganizationMembership } from "@/lib/session";
import { getQueryClient } from "@/lib/tanstack-react-query/hydration";

function ignorePreparationRefusal(error: unknown) {
  if (!isPresentationRefusal(error)) throw error;
}

async function prepareFrame(partnershipId: string) {
  const queryClient = getQueryClient();
  const [scope, session] = await Promise.all([
    queryClient
      .query(
        orpcQuery.projectPartnerships.getScope.queryOptions({
          input: { partnershipId },
          meta: { costTrackerORPC: true },
        }),
      )
      .catch(ignorePreparationRefusal),
    getSession(),
  ]);
  const project =
    scope &&
    (await queryClient
      .query(
        orpcQuery.projects.get.queryOptions({
          input: { projectId: scope.projectId },
          meta: { costTrackerORPC: true },
        }),
      )
      .catch(ignorePreparationRefusal));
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
          .catch(ignorePreparationRefusal)
      : false;

  return {
    partnerProject,
    action:
      canCreate && partnerProject && organizationId && session?.user.id
        ? {
            userId: session.user.id,
            organizationId,
            archived: partnerProject.archived,
          }
        : undefined,
  };
}

export default async function PartnershipParticipantsPage({
  params,
}: {
  params: Promise<{ partnershipId: string }>;
}) {
  if (!(await hasOrganizationMembership())) return null;

  const { partnershipId } = await params;
  const prepared = await prepareFrame(partnershipId).catch((error: unknown) => {
    unstable_rethrow(error);
    console.error("[participations] frame preparation failed", {
      type: error instanceof Error ? error.name : typeof error,
    });
  });
  const t = await getTranslations("participations.app");
  const partnerProject = prepared?.partnerProject;

  return (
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
      action={prepared?.action}
      bodyFallback={<PartnershipParticipantsSkeleton />}
    >
      {prepared ? (
        <PartnershipParticipantsSection
          partnershipId={partnershipId}
          project={partnerProject}
        />
      ) : (
        <ParticipantCoordinationRetry />
      )}
    </ParticipantCoordinationFrame>
  );
}
