"use client";

import {
  useMutationState,
  type MutationStatus,
  type QueryClient,
} from "@tanstack/react-query";

import { authClient } from "@/lib/auth-client";

export const organizationSwitchKey = ["organization-switch"] as const;

const switchFilter = { mutationKey: organizationSwitchKey, exact: true } as const;

export function isOrganizationSwitchBlocking(status: MutationStatus) {
  return status === "pending" || status === "success";
}

export function isOrganizationSwitchBlocked(client: QueryClient) {
  return client
    .getMutationCache()
    .findAll(switchFilter)
    .some(({ state }) => isOrganizationSwitchBlocking(state.status));
}

export function useOrganizationSwitchBlocked() {
  return useMutationState({
    filters: switchFilter,
    select: ({ state }) => state.status,
  }).some(isOrganizationSwitchBlocking);
}

// A successful switch reloads the document; a failed switch leaves the current
// Organization in place and its in-flight writes still need reconciliation.
export async function waitForOrganizationSwitch(client: QueryClient) {
  if (client.isMutating(switchFilter)) {
    await new Promise<void>((resolve) => {
      const unsubscribe = client.getMutationCache().subscribe(() => {
        if (client.isMutating(switchFilter)) return;
        unsubscribe();
        resolve();
      });
    });
  }
  return !isOrganizationSwitchBlocked(client);
}

export function reloadOrganizationPage() {
  window.location.reload();
}

export function useReadyOrganizationContext({
  allowBackgroundRefetch = false,
}: { allowBackgroundRefetch?: boolean } = {}) {
  return useOrganizationContextState({ allowBackgroundRefetch }).ready;
}

export function useOrganizationContextState({
  allowBackgroundRefetch = false,
}: { allowBackgroundRefetch?: boolean } = {}) {
  const switchBlocked = useOrganizationSwitchBlocked();
  const session = authClient.useSession();
  const organization = authClient.useActiveOrganization();
  const state = { switchBlocked, session, organization };
  if (
    switchBlocked ||
    session.isPending ||
    session.error ||
    organization.isPending ||
    organization.error ||
    (!allowBackgroundRefetch &&
      (session.isRefetching || organization.isRefetching))
  )
    return { ...state, ready: null };

  const userId = session.data?.user.id;
  const active = organization.data;
  if (
    !userId ||
    !active ||
    session.data?.session?.activeOrganizationId !== active.id
  )
    return { ...state, ready: null };

  return {
    ...state,
    ready: {
      userId,
      organizationId: active.id,
      role: active.members.find((entry) => entry.userId === userId)?.role ?? null,
    },
  };
}
