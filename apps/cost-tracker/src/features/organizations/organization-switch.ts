"use client";

import { useMutationState } from "@tanstack/react-query";

import { authClient } from "@/lib/auth-client";

export const organizationSwitchKey = ["organization-switch"] as const;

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
  const switchBlocked = useOrganizationSwitchBlocked();
  const session = authClient.useSession();
  const organization = authClient.useActiveOrganization();
  if (
    switchBlocked ||
    session.isPending ||
    session.error ||
    organization.isPending ||
    organization.error ||
    (!allowBackgroundRefetch &&
      (session.isRefetching || organization.isRefetching))
  )
    return null;

  const userId = session.data?.user.id;
  const active = organization.data;
  if (
    !userId ||
    !active ||
    session.data?.session?.activeOrganizationId !== active.id
  )
    return null;

  return {
    userId,
    organizationId: active.id,
    role: active.members.find((entry) => entry.userId === userId)?.role ?? null,
  };
}
