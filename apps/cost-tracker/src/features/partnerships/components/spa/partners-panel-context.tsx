"use client";

import {
  createContext,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  closeWorkPanel,
  openWorkPanel,
} from "@/features/shell/components/panel-controls";

type InvitationSelection = {
  organizationId: string;
  invitationId: string;
  opener: HTMLElement;
  work: HTMLElement | null;
};

type PartnersPanelContext = {
  selection: InvitationSelection | null;
  revision: number;
  open: (
    organizationId: string,
    invitationId: string,
    opener: HTMLElement,
  ) => void;
  close: (trigger: HTMLElement) => void;
  dismiss: (selection: InvitationSelection) => void;
};

const Context = createContext<PartnersPanelContext | null>(null);

export function PartnersPanelProvider({ children }: { children: ReactNode }) {
  const [selection, setSelection] = useState<InvitationSelection | null>(null);
  const [revision, setRevision] = useState(0);
  const current = useRef<InvitationSelection | null>(null);

  function open(
    organizationId: string,
    invitationId: string,
    opener: HTMLElement,
  ) {
    const next = {
      organizationId,
      invitationId,
      opener,
      work: opener.closest<HTMLElement>('[data-shell-region="work"]'),
    };

    current.current = next;
    setSelection(next);
    openWorkPanel(opener);
  }

  function close(trigger: HTMLElement, removed = false) {
    const previous = current.current;
    current.current = null;
    setSelection(null);
    setRevision((value) => value + 1);
    const root = closeWorkPanel(trigger);
    if (previous) {
      const target =
        !removed && previous.opener.isConnected
          ? previous.opener
          : previous.work?.querySelector<HTMLElement>(
              '[data-testid="partners-inbox"]',
            );
      target?.focus({ preventScroll: true });
    } else
      root
        ?.querySelector<HTMLElement>(
          ":scope > [data-work] > [data-panel-trigger]",
        )
        ?.focus({ preventScroll: true });
  }

  function dismiss(selection: InvitationSelection) {
    if (current.current === selection && selection.work?.isConnected) {
      close(selection.work, true);
    }
  }

  return (
    <Context value={{ selection, revision, open, close, dismiss }}>
      {children}
    </Context>
  );
}

export function usePartnersPanel() {
  return useContext(Context);
}
