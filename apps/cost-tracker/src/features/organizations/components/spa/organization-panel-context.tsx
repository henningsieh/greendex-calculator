"use client";

import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { openWorkPanel } from "@/features/shell/components/panel-controls";

type OrganizationPanelSelection = { organizationId: string } & (
  | { kind: "settings" }
  | { kind: "invite"; membershipRole: string }
  | { kind: "manage-invitation"; invitationId: string }
  | { kind: "manage-membership"; membershipId: string; membershipRole: string }
);

type OrganizationPanelContext = {
  selection: OrganizationPanelSelection | null;
  open: (selection: OrganizationPanelSelection, opener: HTMLElement) => void;
  close: (options?: { restoreToWork?: boolean }) => void;
  isCurrent: (selection: OrganizationPanelSelection) => boolean;
  isScopeMounted: () => boolean;
};

const Context = createContext<OrganizationPanelContext | null>(null);

export function OrganizationPanelProvider({ children }: { children: ReactNode }) {
  const [selection, setSelection] = useState<OrganizationPanelSelection | null>(
    null,
  );
  const current = useRef<OrganizationPanelSelection | null>(null);
  const scopeMounted = useRef(false);
  const origin = useRef<HTMLElement | null>(null);
  const work = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    scopeMounted.current = true;
    return () => {
      scopeMounted.current = false;
      current.current = null;
    };
  }, []);

  function open(next: OrganizationPanelSelection, opener: HTMLElement) {
    if (origin.current !== opener) {
      origin.current = opener;
      work.current =
        opener
          .closest("[data-shell]")
          ?.querySelector<HTMLElement>('[data-shell-region="work"]') ?? null;
      current.current = next;
      setSelection(next);
    }
    openWorkPanel(opener);
  }

  function close({ restoreToWork = false } = {}) {
    current.current = null;
    setSelection(null);
    const opener = restoreToWork ? null : origin.current;
    const fallback = work.current;
    const restore = () => {
      const target = opener?.isConnected ? opener : fallback;
      if (!current.current && target?.isConnected)
        target.focus({ preventScroll: true });
      return target;
    };
    const target = restore();
    if (document.activeElement !== target) window.setTimeout(restore, 250);
    origin.current = null;
    work.current = null;
  }

  return (
    <Context
      value={{
        selection,
        open,
        close,
        isCurrent: (action) => current.current === action,
        isScopeMounted: () => scopeMounted.current,
      }}
    >
      {children}
    </Context>
  );
}

export function useOrganizationPanel() {
  return useContext(Context);
}
