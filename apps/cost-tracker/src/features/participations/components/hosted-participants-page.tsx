import { getTranslations } from "@greendex/i18n/server";
import { headers } from "next/headers";
import { Suspense } from "react";

import { ProtectedPageLayout } from "@/components/protected-page-layout";
import { RouteTransition } from "@/components/view-transition-boundaries";
import { ProtectedRouteHeader } from "@/features/breadcrumbs/components/protected-route-header";
import { HostedParticipantsSection } from "@/features/participations/components/hosted-participants-section";
import { HostedParticipantsSkeleton } from "@/features/participations/components/loading-skeletons";
import { PartnershipActions } from "@/features/partnerships/components/partnership-actions";
import { ProjectOptionsLoading } from "@/features/partnerships/components/project-options-loading";
import { hasCostTrackerPermissions } from "@/lib/orpc/middleware";
import { orpcQuery } from "@/lib/orpc/orpc";
import { hasOrganizationMembership } from "@/lib/session";
import {
  getQueryClient,
  swallowPrefetchError,
} from "@/lib/tanstack-react-query/hydration";

export default async function HostedParticipantsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  if (!(await hasOrganizationMembership())) return null;

  const { id } = await params;
  const project = await getQueryClient()
    .query(
      orpcQuery.projects.get.queryOptions({
        input: { projectId: id },
        meta: { costTrackerORPC: true },
      }),
    )
    .catch(swallowPrefetchError);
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
  const t = await getTranslations("participations.app");

  return (
    <RouteTransition>
      <ProtectedPageLayout
        header={
          <ProtectedRouteHeader
            page="participants"
            context={
              hostedProject
                ? { projectId: hostedProject.id, relationship: "hosted" }
                : undefined
            }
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
        <Suspense fallback={<HostedParticipantsSkeleton />}>
          <HostedParticipantsSection
            projectId={id}
            project={hostedProject}
            canManagePartnerships={Boolean(canManage)}
          />
        </Suspense>
      </ProtectedPageLayout>
    </RouteTransition>
  );
}
