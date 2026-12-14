"use client";

import { createContext, use, useState, type ReactNode } from "react";

import type { UserSummary } from "@/features/authentication/types";

interface AccountIdentityValue extends UserSummary {
  setSavedName: (name: string) => void;
}

const AccountIdentity = createContext<AccountIdentityValue | null>(null);

export function AccountIdentityProvider({
  user,
  children,
}: {
  user: UserSummary;
  children: ReactNode;
}) {
  const [sessionUser, setSessionUser] = useState(user);
  const [name, setSavedName] = useState(user.name);
  if (sessionUser.name !== user.name || sessionUser.email !== user.email) {
    setSessionUser(user);
    setSavedName(user.name);
  }
  return (
    <AccountIdentity value={{ name, email: user.email, setSavedName }}>
      {children}
    </AccountIdentity>
  );
}

export function useAccountIdentity() {
  const user = use(AccountIdentity);
  if (!user) throw new Error("Missing SPA account identity");
  return user;
}
