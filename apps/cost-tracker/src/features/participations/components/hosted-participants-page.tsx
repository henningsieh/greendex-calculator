import { getTranslations } from "@greendex/i18n/server";

import {
  DeferredPageActions,
  ProtectedPageLayout,
} from "@/components/protected-page-layout";
import { HostedParticipantsSection } from "@/features/participations/components/hosted-participants-section";
import { HostedParticipantsSkeleton } from "@/features/participations/components/loading-skeletons";
import { PartnershipActionsSkeleton } from "@/features/partnerships/components/partnership-actions-loading";
import { PartnershipActionsSection } from "@/features/partnerships/components/partnership-actions-section";
import { canManagePartnerships } from "@/features/partnerships/management-access";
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
  const projectContext = hostedProject && {
    name: hostedProject.name,
    location: hostedProject.location,
    country: hostedProject.country,
    startDate: hostedProject.startDate,
    endDate: hostedProject.endDate,
    archived: hostedProject.archived,
    partnerOrganizations: hostedProject.partnerOrganizations.map(
      ({ organizationName }) => ({ organizationName }),
    ),
  };
  const canManage =
    hostedProject && !hostedProject.archived
      ? canManagePartnerships("create")
      : undefined;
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
          <DeferredPageActions
            measure={<PartnershipActionsSkeleton measureOnly />}
          >
            <HostedPartnershipActions projectId={id} canManage={canManage} />
          </DeferredPageActions>
        ) : undefined,
      }}
      bodyFallback={<HostedParticipantsSkeleton project={projectContext} />}
    >
      <HostedParticipantsSection
        projectId={id}
        project={projectContext}
        canManagePartnerships={canManage}
      />
    </ProtectedPageLayout>
  );
}

async function HostedPartnershipActions({
  projectId,
  canManage,
}: {
  projectId: string;
  canManage: Promise<boolean>;
}) {
  return (await canManage) ? (
    <DeferredPageActions fallback={<PartnershipActionsSkeleton />}>
      <PartnershipActionsSection projectId={projectId} />
    </DeferredPageActions>
  ) : null;
}
