"use client";

import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  closeWorkPanel,
  openWorkPanel,
} from "@/features/shell/components/panel-controls";

import {
  evaluatePartnersInvitationInteraction,
  type PartnersInvitationInteraction,
} from "./partners-invitation-interaction";

type PartnersPanelContext = {
  selection: Extract<PartnersInvitationInteraction, { phase: "selected" }> | null;
  revision: number;
  open: (
    organizationId: string,
    invitationId: string,
    opener: HTMLElement,
  ) => void;
  close: (trigger: HTMLElement) => void;
  dismiss: (selectionId: symbol) => void;
};

const Context = createContext<PartnersPanelContext | null>(null);

export function PartnersPanelProvider({ children }: { children: ReactNode }) {
  const [interaction, setInteraction] = useState<PartnersInvitationInteraction>({
    phase: "idle",
    revision: 0,
  });
  // Completions must see the latest transition even before React commits it.
  const current = useRef(interaction);
  const focusTargets = useRef<{ opener: HTMLElement; work: HTMLElement | null }>(
    null,
  );

  useLayoutEffect(() => {
    return () => {
      const result = evaluatePartnersInvitationInteraction(current.current, {
        type: "leaveScope",
      });
      if (result.kind === "transition") current.current = result.state;
      focusTargets.current = null;
    };
  }, []);

  function apply(
    event: Parameters<typeof evaluatePartnersInvitationInteraction>[1],
  ) {
    const result = evaluatePartnersInvitationInteraction(current.current, event);
    if (result.kind === "refused") return false;
    current.current = result.state;
    setInteraction(result.state);
    return true;
  }

  function open(
    organizationId: string,
    invitationId: string,
    opener: HTMLElement,
  ) {
    if (
      !apply({
        type: "selectInvitation",
        organizationId,
        invitationId,
        selectionId: Symbol(),
      })
    )
      return;
    focusTargets.current = {
      opener,
      work: opener.closest<HTMLElement>('[data-shell-region="work"]'),
    };
    openWorkPanel(opener);
  }

  function finishClose(trigger: HTMLElement | null, restoreOpener: boolean) {
    const targets = focusTargets.current;
    focusTargets.current = null;
    if (!trigger?.isConnected) return;
    const root = closeWorkPanel(trigger);
    if (!targets) {
      root
        ?.querySelector<HTMLElement>(
          ":scope > [data-work] > [data-panel-trigger]",
        )
        ?.focus({ preventScroll: true });
      return;
    }
    if (restoreOpener && targets.opener.isConnected) {
      targets.opener.focus({ preventScroll: true });
      if (targets.opener.ownerDocument.activeElement === targets.opener) return;
    }
    targets.work
      ?.querySelector<HTMLElement>('[data-testid="partners-inbox"]')
      ?.focus({ preventScroll: true });
  }

  function close(trigger: HTMLElement) {
    if (apply({ type: "closePanel" })) finishClose(trigger, true);
  }

  function dismiss(selectionId: symbol) {
    if (apply({ type: "invitationClosed", selectionId })) {
      finishClose(focusTargets.current?.work ?? null, false);
    }
  }

  return (
    <Context
      value={{
        selection: interaction.phase === "selected" ? interaction : null,
        revision: interaction.revision,
        open,
        close,
        dismiss,
      }}
    >
      {children}
    </Context>
  );
}

export function usePartnersPanel() {
  return useContext(Context);
}
