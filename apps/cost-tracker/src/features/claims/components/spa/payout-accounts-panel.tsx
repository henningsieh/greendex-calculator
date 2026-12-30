"use client";

import { useTranslations } from "@greendex/i18n/client";
import { useId, useRef, useState } from "react";

import { canPartnerEditClaim } from "@/features/claims/claim-lifecycle";
import { useReadyOrganizationContext } from "@/features/organizations/organization-switch";
import { LoadError } from "@/features/participations/components/spa/panel-controls";
import type { Partner } from "@/features/participations/components/spa/workspace-data";
import { useNotifications } from "@/features/shell/components/notifications";
import { getORPCErrorPresentation } from "@/lib/orpc/error-message";
import { ErrorPresentation } from "@/lib/orpc/error-presentation";

import { PayoutAccountCreateForm } from "./payout-account-create-form";
import { PayoutAccountSelector } from "./payout-account-selector";
import { PayoutAccountsPanelSkeleton } from "./payout-accounts-panel-skeleton";
import {
  useClaimDraft,
  usePayoutAccounts,
  useSelectPayoutAccount,
} from "./use-payout-accounts";

export function PayoutAccountsPanel({ project }: { project: Partner }) {
  const context = useReadyOrganizationContext({ allowBackgroundRefetch: true });
  const partnershipId = project.partnership.id;
  if (!context) return <PayoutAccountsPanelSkeleton />;
  return (
    <PayoutAccountsPanelContent
      key={`${context.organizationId}:${partnershipId}`}
      partnershipId={partnershipId}
      organizationId={context.organizationId}
      archived={project.archived}
    />
  );
}

function PayoutAccountsPanelContent({
  partnershipId,
  organizationId,
  archived,
}: {
  partnershipId: string;
  organizationId: string;
  archived: boolean;
}) {
  const t = useTranslations("claims");
  const notifications = useNotifications();
  const list = usePayoutAccounts(partnershipId, organizationId);
  const draft = useClaimDraft(partnershipId, organizationId);
  const select = useSelectPayoutAccount(partnershipId, organizationId);
  const lockExplanationId = useId();
  const selectionGuard = useRef(false);
  const [selectionError, setSelectionError] = useState<unknown>(null);

  if (list.isLoadingError && !list.data) return <LoadError query={list} />;
  if (draft.isLoadingError && !draft.data) return <LoadError query={draft} />;
  if (list.isPending || draft.isPending || !list.data)
    return <PayoutAccountsPanelSkeleton />;

  const data = list.data;
  const locked = archived || !canPartnerEditClaim(draft.data?.status ?? null);
  const selectedId = data.selectedPayoutAccountId;
  const selectedAccount =
    data.accounts.find(({ id }) => id === selectedId) ?? null;

  async function selectAccount(payoutAccountId: string) {
    if (
      !payoutAccountId ||
      payoutAccountId === selectedId ||
      locked ||
      select.isPending ||
      selectionGuard.current
    )
      return;
    selectionGuard.current = true;
    setSelectionError(null);
    try {
      await select.mutateAsync({ partnershipId, payoutAccountId });
      notifications.show(t("payoutAccounts.selectSuccess"));
    } catch (error) {
      setSelectionError(error);
      if (getORPCErrorPresentation(error).key === "PAYOUT_SELECTION_LOCKED")
        void draft.refetch();
    } finally {
      selectionGuard.current = false;
    }
  }

  return (
    <div
      data-testid="payout-accounts-panel"
      data-partnership-id={partnershipId}
      className="space-y-5"
    >
      <header className="space-y-1">
        <h2 className="text-base font-semibold">{t("payoutAccounts.title")}</h2>
        <p className="text-xs text-muted-foreground">
          {t("payoutAccounts.description")}
        </p>
      </header>
      {locked && (
        <p
          id={lockExplanationId}
          aria-live="polite"
          data-testid="payout-selection-locked"
          data-reason={archived ? "archived" : "claim"}
          className="rounded-lg border border-border bg-muted px-3 py-2 text-xs text-muted-foreground"
        >
          {t(
            archived
              ? "payoutAccounts.archivedLocked"
              : "payoutAccounts.selectLocked",
          )}
        </p>
      )}
      {!data.accounts.length ? (
        <div
          data-testid="payout-accounts-empty"
          className="rounded-lg border border-dashed border-border p-4"
        >
          <p className="text-sm font-medium">{t("payoutAccounts.emptyTitle")}</p>
          <p className="text-xs text-muted-foreground">
            {t("payoutAccounts.emptyDescription")}
          </p>
        </div>
      ) : (
        <>
          <PayoutAccountSelector
            accounts={data.accounts}
            selectedId={selectedId}
            label={t("payoutAccounts.listLabel")}
            description={t("payoutAccounts.selectHint")}
            describedBy={locked ? lockExplanationId : undefined}
            readOnly={locked}
            disabled={select.isPending}
            onSelect={(payoutAccountId) => void selectAccount(payoutAccountId)}
          />
          {!selectedId && (
            <p
              aria-live="polite"
              data-testid="payout-accounts-none-selected"
              className="text-xs text-muted-foreground"
            >
              {t("payoutAccounts.noneSelected")}
            </p>
          )}
          {selectedId && !selectedAccount && (
            <p
              aria-live="polite"
              data-testid="payout-accounts-selected-unavailable"
              className="text-xs text-destructive"
            >
              {t("payoutAccounts.selectedUnavailable")}
            </p>
          )}
        </>
      )}
      {selectionError !== null && (
        <div
          role="alert"
          data-testid="payout-selection-error"
          data-error-key={getORPCErrorPresentation(selectionError).key}
          className="text-xs text-destructive"
        >
          <ErrorPresentation error={selectionError} />
        </div>
      )}
      {list.isRefetchError && <LoadError query={list} />}
      {draft.isRefetchError && <LoadError query={draft} />}
      {!archived && (
        <PayoutAccountCreateForm
          partnershipId={partnershipId}
          organizationId={organizationId}
        />
      )}
    </div>
  );
}
