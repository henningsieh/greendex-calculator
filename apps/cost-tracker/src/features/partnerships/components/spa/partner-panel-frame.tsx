"use client";

import { PartnerActions } from "./partner-actions";
import { usePartnersPanel } from "./partners-panel-context";

type Scope = { activeOrganizationId: string; partnerId: string | null };

export function PartnerPanelFrame({ activeOrganizationId, partnerId }: Scope) {
  const panel = usePartnersPanel();
  const selection =
    !partnerId && panel?.selection?.organizationId === activeOrganizationId
      ? panel.selection
      : null;
  const key = JSON.stringify([
    activeOrganizationId,
    partnerId,
    selection?.invitationId,
    panel?.revision,
  ]);

  return (
    <PartnerActions
      key={key}
      partnerId={partnerId}
      invitationId={selection?.invitationId ?? null}
      onDismiss={() => {
        if (selection) panel?.dismiss(selection.selectionId);
      }}
    />
  );
}
