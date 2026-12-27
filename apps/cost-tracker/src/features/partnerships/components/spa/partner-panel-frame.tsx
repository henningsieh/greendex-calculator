"use client";

import { useTranslations } from "@greendex/i18n/client";

import { LoadError } from "@/features/participations/components/spa/panel-controls";

import { PartnerActions } from "./partner-actions";
import { usePartners } from "./partners-data";
import { usePartnersPanel } from "./partners-panel-context";
import { PartnersRowsSkeleton } from "./partners-skeleton";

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

  if (partnerId) return <PartnerRecordActions key={key} partnerId={partnerId} />;

  return (
    <PartnerActions
      key={key}
      partnerId={null}
      invitationId={selection?.invitationId ?? null}
      onDismiss={() => {
        if (selection) panel?.dismiss(selection);
      }}
    />
  );
}

function PartnerRecordActions({ partnerId }: { partnerId: string }) {
  const t = useTranslations("partnerships.workspace");
  const query = usePartners();
  if (query.isError) return <LoadError query={query} />;
  if (!query.data) return <PartnersRowsSkeleton />;
  if (!query.data.some(({ id }) => id === partnerId)) {
    return <p className="text-sm text-muted-foreground">{t("unavailable")}</p>;
  }
  return (
    <PartnerActions
      partnerId={partnerId}
      invitationId={null}
      onDismiss={() => {}}
    />
  );
}
