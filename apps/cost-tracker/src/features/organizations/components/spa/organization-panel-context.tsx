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
  clearActorSelection: (organizationId: string) => void;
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
  const focusRestore = useRef(0);

  useLayoutEffect(() => {
    scopeMounted.current = true;
    return () => {
      scopeMounted.current = false;
      current.current = null;
    };
  }, []);

  function open(next: OrganizationPanelSelection, opener: HTMLElement) {
    focusRestore.current++;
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
    const restoreId = ++focusRestore.current;
    origin.current = null;
    work.current = null;
    if (focusElement(opener)) return;
    const fallbackFocused = focusElement(fallback);
    if ((opener?.isConnected && opener !== fallback) || !fallbackFocused) {
      const focused = document.activeElement;
      window.setTimeout(() => {
        if (
          scopeMounted.current &&
          focusRestore.current === restoreId &&
          (document.activeElement === focused ||
            document.activeElement === document.body) &&
          !focusElement(opener)
        ) {
          focusElement(fallback);
        }
      }, 250);
    }
  }

  function clearActorSelection(organizationId: string) {
    const action = current.current;
    if (
      action?.organizationId === organizationId &&
      (action.kind === "invite" || action.kind === "manage-membership")
    ) {
      close({ restoreToWork: true });
    }
  }

  return (
    <Context
      value={{
        selection,
        open,
        close,
        clearActorSelection,
        isCurrent: (action) => current.current === action,
        isScopeMounted: () => scopeMounted.current,
      }}
    >
      {children}
    </Context>
  );
}

function focusElement(element: HTMLElement | null) {
  if (
    !element?.isConnected ||
    element.closest("[hidden], [inert]") ||
    element.matches(':disabled, [aria-disabled="true"]')
  )
    return false;
  element.focus({ preventScroll: true });
  return document.activeElement === element;
}

export function useOrganizationPanel() {
  return useContext(Context);
}
