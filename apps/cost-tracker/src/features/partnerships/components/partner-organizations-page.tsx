import "@/lib/orpc/client.server";
import { getTranslations } from "@greendex/i18n/server";

import {
  DeferredPageActions,
  ProtectedPageLayout,
} from "@/components/protected-page-layout";
import { ProjectDataErrorBoundary } from "@/components/query-data-error-boundary";
import { PartnerGuideDialog } from "@/features/partnerships/components/partner-guide-dialog";
import { PartnerGuideActionBar } from "@/features/partnerships/components/partner-guide-dialog";
import { PartnerPageActionsLoading } from "@/features/partnerships/components/partner-page-actions-loading";
import { PartnershipActionsSection } from "@/features/partnerships/components/partnership-actions-section";
import { PartnerOrganizationsBodySkeleton } from "@/features/partnerships/components/partnership-loading-states";
import { ProjectPartnershipSection } from "@/features/partnerships/components/project-partnership-section";
import { canManagePartnerships } from "@/features/partnerships/management-access";
import { hasOrganizationMembership } from "@/lib/session";

export default async function PartnerOrganizationsPage() {
  if (!(await hasOrganizationMembership())) return null;

  const t = await getTranslations("partnerships");
  const canCreate = canManagePartnerships("create");
  return (
    <ProjectDataErrorBoundary resource="Project Partnerships">
      <ProtectedPageLayout
        header={{
          page: "partners",
          title: t("partnerOrganizations.page.title"),
          description: t("partnerOrganizations.page.description"),
          actionBar: (
            <PartnerGuideDialog>
              <DeferredPageActions fallback={<PartnerPageActionsLoading />}>
                <PartnerPageActions canCreate={canCreate} />
              </DeferredPageActions>
            </PartnerGuideDialog>
          ),
        }}
        bodyFallback={<PartnerOrganizationsBodySkeleton />}
      >
        <ProjectPartnershipSection canCreate={canCreate} />
      </ProtectedPageLayout>
    </ProjectDataErrorBoundary>
  );
}

async function PartnerPageActions({
  canCreate,
}: {
  canCreate: Promise<boolean>;
}) {
  return (await canCreate) ? (
    <PartnershipActionsSection fallbackActions={<PartnerGuideActionBar />} />
  ) : (
    <PartnerGuideActionBar />
  );
}
