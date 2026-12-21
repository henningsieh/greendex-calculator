"use client";

import {
  createContext,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { openWorkPanel } from "@/features/shell/components/panel-controls";

type OrganizationPanelContext = {
  organizationId: string | null;
  open: (organizationId: string, opener: HTMLElement) => void;
  close: () => void;
};

const Context = createContext<OrganizationPanelContext | null>(null);

export function OrganizationPanelProvider({ children }: { children: ReactNode }) {
  const [organizationId, setOrganizationId] = useState<string | null>(null);
  const origin = useRef<HTMLElement | null>(null);
  const work = useRef<HTMLElement | null>(null);

  function open(id: string, opener: HTMLElement) {
    origin.current = opener;
    work.current =
      opener
        .closest("[data-shell]")
        ?.querySelector<HTMLElement>('[data-shell-region="work"]') ?? null;
    setOrganizationId(id);
    openWorkPanel(opener);
  }

  function close() {
    setOrganizationId(null);
    const opener = origin.current;
    const fallback = work.current;
    const restore = () => {
      const target = opener?.isConnected ? opener : fallback;
      if (target?.isConnected) target.focus({ preventScroll: true });
    };
    restore();
    if (document.activeElement !== opener) window.setTimeout(restore, 250);
    origin.current = null;
    work.current = null;
  }

  return <Context value={{ organizationId, open, close }}>{children}</Context>;
}

export function useOrganizationPanel() {
  return useContext(Context);
}
