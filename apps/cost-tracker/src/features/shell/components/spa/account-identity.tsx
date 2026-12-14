"use client";

import { createContext, use, type ReactNode } from "react";

import type { UserSummary } from "@/features/authentication/types";

const AccountIdentity = createContext<UserSummary | null>(null);

export function AccountIdentityProvider({
  user,
  children,
}: {
  user: UserSummary;
  children: ReactNode;
}) {
  return <AccountIdentity value={user}>{children}</AccountIdentity>;
}

export function useAccountIdentity() {
  const user = use(AccountIdentity);
  if (!user) throw new Error("Missing SPA account identity");
  return user;
}
