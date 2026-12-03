import "@/lib/orpc/client.server";
import { getTranslations } from "@greendex/i18n/server";
import { headers } from "next/headers";
import { Suspense } from "react";

import { PageActionBarLoading } from "@/components/loading-skeletons";
import {
  DeferredPageActions,
  ProtectedPageLayout,
} from "@/components/protected-page-layout";
import { ProjectDataErrorBoundary } from "@/components/query-data-error-boundary";
import {
  PartnerGuideActionBar,
  PartnerGuideDialog,
} from "@/features/partnerships/components/partner-guide-dialog";
import { PartnerOrganizationsTabs } from "@/features/partnerships/components/partner-organizations-tabs";
import { PartnershipActionsSection } from "@/features/partnerships/components/partnership-actions-section";
import { ProjectPartnershipsSkeleton } from "@/features/partnerships/components/partnership-loading-states";
import { ProjectPartnershipSection } from "@/features/partnerships/components/project-partnership-section";
import { SetupLinkList } from "@/features/partnerships/components/setup-link";
import { hasCostTrackerPermissions } from "@/lib/orpc/middleware";
import { isPresentationRefusal } from "@/lib/orpc/presentation-refusal";
import { hasOrganizationMembership } from "@/lib/session";

export default async function PartnerOrganizationsPage() {
  if (!(await hasOrganizationMembership())) return null;

  const t = await getTranslations("partnerships");

  // No network gate here: viewers without access hit the page error
  // boundary through the same denial projectPartnerships.list enforces.
  // The boundary wraps header and guide too, so a denial replaces the
  // whole page exactly like the Project workspace does.
  const requestHeaders = await headers();
  const [canCreateProjectPartnership, canRemoveProjectPartnership] =
    await Promise.all(
      (["create", "delete"] as const).map((action) =>
        hasCostTrackerPermissions(requestHeaders, {
          projectPartnership: [action],
        }).catch((error: unknown) => {
          if (isPresentationRefusal(error)) return false;
          throw error;
        }),
      ),
    );
  return (
    <ProjectDataErrorBoundary resource="Project Partnerships">
      <ProtectedPageLayout
        header={{
          page: "partners",
          title: t("partnerOrganizations.page.title"),
          description: t("partnerOrganizations.page.description"),
          actionBar: (
            <PartnerGuideDialog>
              {canCreateProjectPartnership ? (
                <DeferredPageActions
                  fallback={
                    <>
                      <PageActionBarLoading count={2} />
                      <PartnerGuideActionBar />
                    </>
                  }
                >
                  <PartnershipActionsSection />
                </DeferredPageActions>
              ) : (
                <PartnerGuideActionBar />
              )}
            </PartnerGuideDialog>
          ),
        }}
      >
        <PartnerOrganizationsTabs
          showInvitations={canCreateProjectPartnership}
          partnerships={
            <Suspense fallback={<ProjectPartnershipsSkeleton />}>
              <ProjectPartnershipSection
                canCreate={canCreateProjectPartnership ?? false}
                canRemove={canRemoveProjectPartnership ?? false}
              />
            </Suspense>
          }
          invitations={canCreateProjectPartnership && <SetupLinkList />}
        />
      </ProtectedPageLayout>
    </ProjectDataErrorBoundary>
  );
}
