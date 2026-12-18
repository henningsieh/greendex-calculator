import "server-only";
import { OrganizationRestricted } from "@/features/organizations/components/spa/organization-restricted";
import { OrganizationWorkspace } from "@/features/organizations/components/spa/organization-workspace";
import { resolveStaffOrganizationContext } from "@/features/organizations/staff-eligibility";
import { canManageStaffInvitations } from "@/features/organizations/staff-invitation-policy";
import {
  staffInvitationsOptions,
  staffMembersOptions,
} from "@/features/organizations/staff-query-options";
import { orpc, orpcQuery } from "@/lib/orpc/orpc";
import { getSession, hasOrganizationMembership } from "@/lib/session";
import {
  getQueryClient,
  HydrateClient,
  swallowPrefetchError,
} from "@/lib/tanstack-react-query/hydration";

export async function OrganizationDestination() {
  // Keep direct entry consistent with the legacy route: Organization recovery
  // owns the no-Membership state, so this destination renders no scoped data.
  if (!(await hasOrganizationMembership())) return null;

  const [session, memberships] = await Promise.all([
    getSession(),
    orpc.organizations.listMemberships(),
  ]);
  const context = resolveStaffOrganizationContext({
    memberships,
    activeOrganizationId: session?.session.activeOrganizationId ?? null,
  });
  if (context.status !== "ready") return null;

  const active = memberships.find(
    ({ id }) => id === context.activeOrganizationId,
  );
  if (!active) return null;
  // Match the legacy Organization pages, which only serve Owners and Admins.
  if (!canManageStaffInvitations(active.role)) {
    return (
      <OrganizationRestricted
        activeOrganizationId={context.activeOrganizationId}
        organizations={memberships}
        showSwitcher={context.showSwitcher}
      />
    );
  }

  const queryClient = getQueryClient();
  // Pending queries dehydrate into the destination; each section suspends
  // independently instead of delaying the workspace shell.
  void Promise.all([
    queryClient
      .query(
        orpcQuery.organizations.getSettings.queryOptions({
          input: { organizationId: context.activeOrganizationId },
          meta: { costTrackerORPC: true },
        }),
      )
      .catch(swallowPrefetchError),
    queryClient
      .query(staffMembersOptions(context.activeOrganizationId))
      .catch(swallowPrefetchError),
    queryClient
      .query(staffInvitationsOptions(context.activeOrganizationId))
      .catch(swallowPrefetchError),
  ]);

  return (
    <HydrateClient client={queryClient}>
      <OrganizationWorkspace
        activeOrganizationId={context.activeOrganizationId}
        membershipRole={active.role}
        organizations={memberships}
      />
    </HydrateClient>
  );
}
