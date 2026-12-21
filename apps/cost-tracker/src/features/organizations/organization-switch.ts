"use client";

import { useMutationState, type QueryClient } from "@tanstack/react-query";

import { authClient } from "@/lib/auth-client";

export const organizationSwitchKey = ["organization-switch"] as const;

export function isOrganizationSwitchBlocked(client: QueryClient) {
  return client
    .getMutationCache()
    .findAll({ mutationKey: organizationSwitchKey, exact: true })
    .some(
      ({ state }) => state.status === "pending" || state.status === "success",
    );
}

export function useOrganizationSwitchBlocked() {
  return useMutationState({
    filters: { mutationKey: organizationSwitchKey, exact: true },
    select: ({ state }) => state.status,
  }).some((status) => status === "pending" || status === "success");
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
