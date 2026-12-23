import { DEFAULT_PAGE_SIZE } from "@greendex/config/pagination";
import { getTranslations } from "@greendex/i18n/server";
import { headers } from "next/headers";

import { ContentContainer } from "@/components/content-container";
import { PageHeader } from "@/components/page-header";
import { NuqsProvider } from "@/components/providers/nuqs-adapter";
import { OrganizationDashboard } from "@/features/organizations/components/organization-dashboard";
import { canViewOrganizationDashboardData } from "@/features/organizations/dashboard-access";
import { ORGANIZATION_ICONS } from "@/features/organizations/organization-icons";
import { MEMBER_ROLES } from "@/features/organizations/types";
import { DEFAULT_PROJECT_SORT } from "@/features/projects/types";
import { auth } from "@/lib/better-auth";
import { orpcQuery } from "@/lib/orpc/orpc";
import {
  getQueryClient,
  swallowPrefetchError,
} from "@/lib/tanstack-react-query/hydration";
// See apps/calculator/docs/README.md#instant-navigation-opt-outs.
export const instant = false;

export default async function DashboardPage() {
  const t = await getTranslations("organization.dashboard");
  const queryClient = getQueryClient();

  // Get session and organizations for server-side data
  const session = await auth.api.getSession({
    headers: await headers(),
  });
  const organizations = await auth.api.listOrganizations({
    headers: await headers(),
  });

  const activeOrganizationId =
    session?.session?.activeOrganizationId || organizations[0]?.id || "";

  const canViewOrganizationData = await canViewOrganizationDashboardData(
    session,
    activeOrganizationId,
  );

  const prefetches: Promise<unknown>[] = [
    queryClient
      .query(
        orpcQuery.projects.list.queryOptions({
          input: {
            sort_by: DEFAULT_PROJECT_SORT.column,
          },
        }),
      )
      .catch(swallowPrefetchError),
    queryClient
      .query(orpcQuery.betterauth.getSession.queryOptions())
      .catch(swallowPrefetchError),
    queryClient
      .query(orpcQuery.organizations.list.queryOptions())
      .catch(swallowPrefetchError),
  ];
  if (canViewOrganizationData) {
    prefetches.push(
      queryClient
        .query(
          orpcQuery.members.search.queryOptions({
            input: {
              organizationId: activeOrganizationId,
              filters: {
                roles: [MEMBER_ROLES.Participant],
                search: undefined,
                sortBy: undefined,
                sortDirection: "asc",
                limit: DEFAULT_PAGE_SIZE,
                offset: 0,
              },
            },
          }),
        )
        .catch(swallowPrefetchError),
      queryClient
        .query(
          orpcQuery.organizations.getStats.queryOptions({
            input: {
              organizationId: activeOrganizationId,
            },
          }),
        )
        .catch(swallowPrefetchError),
    );
  }
  await Promise.all(prefetches);

  return (
    <div className="space-y-8">
      <PageHeader
        icon={<ORGANIZATION_ICONS.dashboard />}
        title={t("title")}
        description={t("description")}
      />
      <ContentContainer width="lg">
        <NuqsProvider>
          <OrganizationDashboard
            organizationId={activeOrganizationId}
            canViewOrganizationData={canViewOrganizationData}
          />
        </NuqsProvider>
      </ContentContainer>
    </div>
  );
}
