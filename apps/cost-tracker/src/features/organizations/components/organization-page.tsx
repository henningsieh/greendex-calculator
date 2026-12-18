import { getTranslations } from "@greendex/i18n/server";

import { PageActionBarSkeleton } from "@/components/page-action-bar";
import {
  DeferredPageActions,
  ProtectedPageLayout,
} from "@/components/protected-page-layout";
import { resolveActiveMembershipRole } from "@/features/organizations/access";
import {
  OrganizationSettingsSkeleton,
  OrganizationTeamSkeleton,
} from "@/features/organizations/components/organization-loading-states";
import { OrganizationPageSection } from "@/features/organizations/components/organization-page-section";
import { StaffInviteAction } from "@/features/organizations/components/staff-invite-action";
import type { OrganizationPageKind } from "@/features/organizations/types";
import { getSession, hasOrganizationMembership } from "@/lib/session";

export async function OrganizationTeamPage() {
  return OrganizationPageView({ page: "team" });
}

export default async function OrganizationPage() {
  return OrganizationPageView({ page: "settings" });
}

async function OrganizationPageView({ page }: { page: OrganizationPageKind }) {
  // The shell can show recovery while this page still runs. Do not redirect
  // away from its creation form before an active Membership exists.
  if (!(await hasOrganizationMembership())) return null;

  const t = await getTranslations("organizations");
  return (
    <ProtectedPageLayout
      header={{
        page,
        description: t(
          page === "team" ? "page.teamDescription" : "page.settingsDescription",
        ),
        actionBar:
          page === "team" ? (
            <DeferredPageActions
              fallback={
                <PageActionBarSkeleton
                  actions={[
                    {
                      id: "open-staff-invitation",
                      label: t("team.inviteTitle"),
                      variant: "default",
                    },
                  ]}
                />
              }
            >
              <StaffInviteActionSection />
            </DeferredPageActions>
          ) : undefined,
      }}
      bodyFallback={
        page === "settings" ? (
          <OrganizationSettingsSkeleton />
        ) : (
          <OrganizationTeamSkeleton />
        )
      }
    >
      <OrganizationPageSection page={page} />
    </ProtectedPageLayout>
  );
}

async function StaffInviteActionSection() {
  const [membershipRole, session] = await Promise.all([
    resolveActiveMembershipRole(),
    getSession(),
  ]);
  const activeOrganizationId = session?.session.activeOrganizationId;
  if (!activeOrganizationId) return null;
  return (
    <StaffInviteAction
      activeOrganizationId={activeOrganizationId}
      membershipRole={membershipRole}
    />
  );
}
