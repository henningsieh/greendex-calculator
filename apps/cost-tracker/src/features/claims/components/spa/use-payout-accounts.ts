"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";

import { orpcQuery } from "@/lib/orpc/orpc";
import type { Outputs } from "@/lib/orpc/router";

export type PayoutAccount =
  Outputs["claims"]["listPayoutAccounts"]["accounts"][number];
export type PayoutAccounts = Outputs["claims"]["listPayoutAccounts"];
export type ClaimDraft = Outputs["claims"]["getDraft"];

const policy = {
  meta: { costTrackerORPC: true },
  retry: false,
  staleTime: 15000,
} as const;

// The Organization segment keeps one Organization's cached accounts out of the
// next one's render during a switch.
export function payoutAccountsQueryOptions(
  partnershipId: string,
  organizationId: string,
) {
  const input = { partnershipId };
  return orpcQuery.claims.listPayoutAccounts.queryOptions({
    input,
    queryKey: [
      ...orpcQuery.claims.listPayoutAccounts.queryKey({ input }),
      organizationId,
    ],
    ...policy,
  });
}

export function claimDraftQueryOptions(
  partnershipId: string,
  organizationId: string,
) {
  const input = { partnershipId };
  return orpcQuery.claims.getDraft.queryOptions({
    input,
    queryKey: [...orpcQuery.claims.getDraft.queryKey({ input }), organizationId],
    ...policy,
  });
}

export function usePayoutAccounts(partnershipId: string, organizationId: string) {
  return useQuery(payoutAccountsQueryOptions(partnershipId, organizationId));
}

export function useClaimDraft(partnershipId: string, organizationId: string) {
  return useQuery(claimDraftQueryOptions(partnershipId, organizationId));
}

export function appendPayoutAccount(
  client: QueryClient,
  partnershipId: string,
  organizationId: string,
  account: PayoutAccount,
) {
  const queryKey = payoutAccountsQueryOptions(
    partnershipId,
    organizationId,
  ).queryKey;
  client.setQueryData<PayoutAccounts>(queryKey, (current) =>
    current && !current.accounts.some(({ id }) => id === account.id)
      ? { ...current, accounts: [...current.accounts, account] }
      : current,
  );
}

export function setSelectedPayoutAccount(
  client: QueryClient,
  partnershipId: string,
  organizationId: string,
  payoutAccountId: string,
) {
  const queryKey = payoutAccountsQueryOptions(
    partnershipId,
    organizationId,
  ).queryKey;
  client.setQueryData<PayoutAccounts>(queryKey, (current) =>
    current ? { ...current, selectedPayoutAccountId: payoutAccountId } : current,
  );
}

function invalidatePayoutAccounts(client: QueryClient, partnershipId: string) {
  return client.invalidateQueries({
    queryKey: orpcQuery.claims.listPayoutAccounts.queryKey({
      input: { partnershipId },
    }),
  });
}

export function useCreatePayoutAccount(
  partnershipId: string,
  organizationId: string,
) {
  const client = useQueryClient();
  return useMutation(
    orpcQuery.claims.createPayoutAccount.mutationOptions({
      onSuccess: async (account) => {
        appendPayoutAccount(client, partnershipId, organizationId, account);
        await invalidatePayoutAccounts(client, partnershipId);
      },
    }),
  );
}

export function useSelectPayoutAccount(
  partnershipId: string,
  organizationId: string,
) {
  const client = useQueryClient();
  return useMutation(
    orpcQuery.claims.selectPayoutAccount.mutationOptions({
      onSuccess: async ({ payoutAccountId }) => {
        setSelectedPayoutAccount(
          client,
          partnershipId,
          organizationId,
          payoutAccountId,
        );
        await invalidatePayoutAccounts(client, partnershipId);
      },
    }),
  );
}
