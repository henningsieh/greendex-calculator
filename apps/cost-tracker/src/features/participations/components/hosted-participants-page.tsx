import { getTranslations } from "@greendex/i18n/server";
import { headers } from "next/headers";

import {
  DeferredPageActions,
  ProtectedPageLayout,
} from "@/components/protected-page-layout";
import { HostedParticipantsSection } from "@/features/participations/components/hosted-participants-section";
import { HostedParticipantsSkeleton } from "@/features/participations/components/loading-skeletons";
import { PartnershipActionsSkeleton } from "@/features/partnerships/components/partnership-actions-loading";
import { PartnershipActionsSection } from "@/features/partnerships/components/partnership-actions-section";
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
    <ProtectedPageLayout
      header={{
        page: "participants",
        context: hostedProject
          ? { projectId: hostedProject.id, relationship: "hosted" }
          : undefined,
        description: t("reportDescription"),
        actionBar: canManage ? (
          <DeferredPageActions fallback={<PartnershipActionsSkeleton />}>
            <PartnershipActionsSection projectId={id} />
          </DeferredPageActions>
        ) : undefined,
      }}
      bodyFallback={<HostedParticipantsSkeleton />}
    >
      <HostedParticipantsSection
        projectId={id}
        project={hostedProject}
        canManagePartnerships={Boolean(canManage)}
      />
    </ProtectedPageLayout>
  );
}
