import type { QueryClient } from "@tanstack/react-query";
import { Suspense } from "react";

import { PartnerOrganizationsTabs } from "@/features/partnerships/components/partner-organizations-tabs";
import { ProjectPartnershipsSkeleton } from "@/features/partnerships/components/partnership-loading-states";
import { ProjectPartnershipManager } from "@/features/partnerships/components/project-partnership-manager";
import { SetupLinkList } from "@/features/partnerships/components/setup-link";
import { canManagePartnerships } from "@/features/partnerships/management-access";
import { orpcQuery } from "@/lib/orpc/orpc";
import {
  getQueryClient,
  HydrateClient,
  swallowPrefetchError,
} from "@/lib/tanstack-react-query/hydration";

export async function ProjectPartnershipSection({
  canCreate,
}: {
  canCreate: Promise<boolean>;
}) {
  const queryClient = getQueryClient();
  const ready = Promise.all([
    queryClient
      .query(
        orpcQuery.projectPartnerships.list.queryOptions({
          meta: { costTrackerORPC: true },
        }),
      )
      .catch(swallowPrefetchError),
    canManagePartnerships("delete"),
  ]);
  const showInvitations = await canCreate;
  return (
    <PartnerOrganizationsTabs
      showInvitations={showInvitations}
      partnerships={
        <Suspense fallback={<ProjectPartnershipsSkeleton />}>
          <HydratedPartnerships
            client={queryClient}
            canCreate={showInvitations}
            ready={ready}
          />
        </Suspense>
      }
      invitations={showInvitations && <SetupLinkList />}
    />
  );
}

async function HydratedPartnerships({
  client,
  canCreate,
  ready,
}: {
  client: QueryClient;
  canCreate: boolean;
  ready: Promise<[unknown, boolean]>;
}) {
  const [, canRemove] = await ready;
  return (
    <HydrateClient client={client}>
      <ProjectPartnershipManager canCreate={canCreate} canRemove={canRemove} />
    </HydrateClient>
  );
}
