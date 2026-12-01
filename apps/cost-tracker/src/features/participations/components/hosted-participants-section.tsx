import { getTranslations } from "@greendex/i18n/server";
import { headers } from "next/headers";
import { Suspense } from "react";

import { ProtectedPageLayout } from "@/components/protected-page-layout";
import { ProjectDataErrorBoundary } from "@/components/query-data-error-boundary";
import { ProtectedRouteHeader } from "@/features/breadcrumbs/components/protected-route-header";
import { HostedParticipantReport } from "@/features/participations/components/hosted-participant-report";
import { PartnershipActions } from "@/features/partnerships/components/partnership-actions";
import { ProjectOptionsLoading } from "@/features/partnerships/components/project-options-loading";
import { hasCostTrackerPermissions } from "@/lib/orpc/middleware";
import { orpcQuery } from "@/lib/orpc/orpc";
import { isPresentationRefusal } from "@/lib/orpc/presentation-refusal";
import {
  getQueryClient,
  HydrateClient,
  swallowPrefetchError,
} from "@/lib/tanstack-react-query/hydration";

export async function HostedParticipantsSection({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const queryClient = getQueryClient();
  const reportProjectId = await queryClient
    .query(
      orpcQuery.participations.listHostedReport.queryOptions({
        input: { projectId: id },
        meta: { costTrackerORPC: true },
      }),
    )
    .then((report) => report.projectId)
    .catch((error: unknown) => {
      swallowPrefetchError(error);
      return isPresentationRefusal(error) ? null : undefined;
    });

  const project =
    reportProjectId !== null
      ? await queryClient
          .query(
            orpcQuery.projects.get.queryOptions({
              input: { projectId: id },
              meta: { costTrackerORPC: true },
            }),
          )
          .catch(swallowPrefetchError)
      : undefined;
  const projectId =
    reportProjectId ??
    (project?.relationship === "hosted" ? project.id : undefined);
  const t = await getTranslations("participations.app");
  const hostedProject = project?.relationship === "hosted" ? project : undefined;
  const canManage =
    hostedProject && !hostedProject.archived
      ? await headers()
          .then((requestHeaders) =>
            hasCostTrackerPermissions(requestHeaders, {
              projectPartnership: ["create"],
            }),
          )
          .catch(() => false)
      : false;

  return (
    <ProtectedPageLayout
      header={
        <ProtectedRouteHeader
          page="participants"
          context={projectId ? { projectId, relationship: "hosted" } : undefined}
          description={t("reportDescription")}
          rightButton={
            canManage ? (
              <Suspense fallback={<ProjectOptionsLoading />}>
                <PartnershipActions projectId={id} />
              </Suspense>
            ) : undefined
          }
        />
      }
    >
      <HydrateClient client={queryClient}>
        <ProjectDataErrorBoundary resource="the Hosting Participant view">
          <HostedParticipantReport
            projectId={id}
            project={
              hostedProject && {
                name: hostedProject.name,
                location: hostedProject.location,
                country: hostedProject.country,
                startDate: hostedProject.startDate,
                endDate: hostedProject.endDate,
                archived: hostedProject.archived,
                partnerOrganizations: hostedProject.partnerOrganizations,
              }
            }
            canManagePartnerships={Boolean(canManage)}
          />
        </ProjectDataErrorBoundary>
      </HydrateClient>
    </ProtectedPageLayout>
  );
}
