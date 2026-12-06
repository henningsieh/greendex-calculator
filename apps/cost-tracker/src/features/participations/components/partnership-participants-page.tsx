import { PROJECT_PARTICIPATION_CREATE } from "@greendex/auth/project-authorization";
import { getTranslations } from "@greendex/i18n/server";
import { headers } from "next/headers";
import { unstable_rethrow } from "next/navigation";

import { PartnershipParticipantsSkeleton } from "@/features/participations/components/loading-skeletons";
import type { ParticipantCoordinationActionResult } from "@/features/participations/components/participant-coordination-actions";
import {
  ParticipantCoordinationFrame,
  ParticipantCoordinationRetry,
} from "@/features/participations/components/participant-coordination-frame";
import { PartnershipParticipantsSection } from "@/features/participations/components/partnership-participants-section";
import { hasCostTrackerPermissions } from "@/lib/orpc/middleware";
import { orpcQuery } from "@/lib/orpc/orpc";
import { isPresentationRefusal } from "@/lib/orpc/presentation-refusal";
import type { Outputs } from "@/lib/orpc/router";
import { getSession, hasOrganizationMembership } from "@/lib/session";
import { getQueryClient } from "@/lib/tanstack-react-query/hydration";

function ignorePreparationRefusal(error: unknown) {
  if (!isPresentationRefusal(error)) throw error;
}

async function prepareFrame(partnershipId: string) {
  const queryClient = getQueryClient();
  const scope = await queryClient
    .query(
      orpcQuery.projectPartnerships.getScope.queryOptions({
        input: { partnershipId },
        meta: { costTrackerORPC: true },
      }),
    )
    .catch(ignorePreparationRefusal);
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
  return {
    partnerProject:
      project?.relationship === "partner" &&
      project.id === scope?.projectId &&
      project.partnership.id === partnershipId
        ? project
        : undefined,
  };
}

async function prepareAction(
  project: Extract<Outputs["projects"]["get"], { relationship: "partner" }>,
): Promise<ParticipantCoordinationActionResult> {
  try {
    const session = await getSession();
    const organizationId = session?.session.activeOrganizationId;
    if (!organizationId || !session?.user.id) return;
    if (
      await hasCostTrackerPermissions(
        await headers(),
        PROJECT_PARTICIPATION_CREATE,
      )
    ) {
      return {
        userId: session.user.id,
        organizationId,
        archived: project.archived,
      };
    }
  } catch (error) {
    unstable_rethrow(error);
    if (isPresentationRefusal(error)) return;
    console.error("[participations] action preparation failed", {
      type: error instanceof Error ? error.name : typeof error,
    });
    return "retry";
  }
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
      action={partnerProject ? prepareAction(partnerProject) : undefined}
      bodyFallback={<PartnershipParticipantsSkeleton project={partnerProject} />}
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
