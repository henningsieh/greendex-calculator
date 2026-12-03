import { ProjectDataErrorBoundary } from "@/components/query-data-error-boundary";
import { OrganizationSettings } from "@/features/organizations/components/organization-settings";
import { OrganizationTeam } from "@/features/organizations/components/organization-team";
import {
  staffInvitationsOptions,
  staffMembersOptions,
} from "@/features/organizations/staff-query-options";
import type { OrganizationPageKind } from "@/features/organizations/types";
import { orpcQuery } from "@/lib/orpc/orpc";
import {
  getQueryClient,
  HydrateClient,
  swallowPrefetchError,
} from "@/lib/tanstack-react-query/hydration";

export async function OrganizationPageSection({
  page,
}: {
  page: OrganizationPageKind;
}) {
  const queryClient = getQueryClient();
  if (page === "settings") {
    await queryClient
      .query(
        orpcQuery.organizations.getSettings.queryOptions({
          meta: { costTrackerORPC: true },
        }),
      )
      .catch(swallowPrefetchError);
  } else {
    await Promise.all([
      queryClient.query(staffMembersOptions).catch(swallowPrefetchError),
      queryClient.query(staffInvitationsOptions).catch(swallowPrefetchError),
    ]);
  }

  return (
    <HydrateClient client={queryClient}>
      <ProjectDataErrorBoundary
        resource={
          page === "settings" ? "Organization settings" : "Organization staff"
        }
      >
        {page === "settings" ? <OrganizationSettings /> : <OrganizationTeam />}
      </ProjectDataErrorBoundary>
    </HydrateClient>
  );
}
