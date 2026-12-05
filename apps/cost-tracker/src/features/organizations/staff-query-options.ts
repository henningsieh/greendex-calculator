import { orpcQuery } from "@/lib/orpc/orpc";

export const staffMembersOptions =
  orpcQuery.organizations.listMembers.queryOptions({
    input: {},
    meta: { costTrackerORPC: true },
  });

export const staffInvitationsOptions =
  orpcQuery.organizations.listPendingInvitations.queryOptions({
    input: {},
    meta: { costTrackerORPC: true },
  });
