import { orpcQuery } from "@/lib/orpc/orpc";

export function staffMembersOptions(organizationId: string) {
  return orpcQuery.organizations.listMembers.queryOptions({
    input: { organizationId },
    meta: { costTrackerORPC: true, organizationFacts: true },
  });
}

export function staffInvitationsOptions(organizationId: string) {
  return orpcQuery.organizations.listPendingInvitations.queryOptions({
    input: { organizationId },
    meta: { costTrackerORPC: true, organizationFacts: true },
  });
}

export function staffInvitationMutationKey(organizationId: string) {
  return ["staff-invitation-write", organizationId] as const;
}
