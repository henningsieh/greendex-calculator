"use client";

import { useTranslations } from "@greendex/i18n/client";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@ui-sdk/react/button";
import { LoaderCircleIcon } from "lucide-react";
import { useState } from "react";

import {
  ClaimErrorAlert,
  claimPrimaryActionClass,
  claimSectionClass,
} from "@/features/claims/components/spa/claim-form-controls";
import { PayoutAccountCreateForm } from "@/features/claims/components/spa/payout-account-create-form";
import { PayoutAccountDetails } from "@/features/claims/components/spa/payout-account-display";
import { PayoutAccountSelector } from "@/features/claims/components/spa/payout-account-selector";
import type { PartnerClaim, PartnerClaimPayout } from "@/features/claims/types";
import { useNotifications } from "@/features/shell/components/notifications";
import { orpc, orpcQuery } from "@/lib/orpc/orpc";

export function PartnerClaimPayout({
  partnershipId,
  organizationId,
  draft,
  payout,
  editable,
  authorized = true,
  archived = false,
  refresh,
}: {
  partnershipId: string;
  organizationId: string;
  draft: PartnerClaim;
  payout: PartnerClaimPayout;
  editable: boolean;
  authorized?: boolean;
  archived?: boolean;
  refresh: () => Promise<void>;
}) {
  const t = useTranslations("claims");
  const client = useQueryClient();
  const notifications = useNotifications();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<{ error: unknown } | null>(null);
  const [optimisticSelection, setOptimisticSelection] = useState<string | null>(
    null,
  );
  const busy = pending;
  const selectedId =
    optimisticSelection ?? payout.selectedPayoutAccountId ?? null;
  const account = payout.accounts.find((item) => item.id === selectedId);
  const canCreateAccount = authorized && !archived;
  const input = { partnershipId };

  async function selectAccount(payoutAccountId: string) {
    if (!editable || busy) return;
    setPending(true);
    setError(null);
    setOptimisticSelection(payoutAccountId);
    try {
      const selection = await orpc.claims.selectPayoutAccount({
        partnershipId,
        payoutAccountId,
      });
      client.setQueryData<PartnerClaimPayout>(
        orpcQuery.claims.listPayoutAccounts.queryKey({ input }),
        (current) =>
          current
            ? {
                ...current,
                selectedPayoutAccountId: selection.payoutAccountId,
              }
            : current,
      );
      notifications.show(t("workspace.toast.payoutSelected"));
      await refresh();
      setOptimisticSelection(null);
    } catch (cause) {
      setOptimisticSelection(null);
      setError({ error: cause });
    } finally {
      setPending(false);
    }
  }

  async function saveDraft() {
    if (!editable || busy) return;
    setPending(true);
    setError(null);
    try {
      await orpc.claims.saveDraft(input);
      notifications.show(
        t(draft ? "workspace.toast.claimSaved" : "workspace.toast.claimCreated"),
      );
      await refresh();
    } catch (cause) {
      setError({ error: cause });
    } finally {
      setPending(false);
    }
  }

  return (
    <section
      id="claim-payout"
      aria-labelledby="claim-payout-title"
      className={claimSectionClass}
      data-testid="partner-claim-payout"
    >
      <div className="space-y-1">
        <h2 id="claim-payout-title" className="text-lg font-semibold">
          {t("workspace.payout.title")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t("workspace.setup.description")}
        </p>
      </div>
      {payout.accounts.length ? (
        <PayoutAccountSelector
          accounts={payout.accounts}
          selectedId={selectedId}
          label={t("workspace.payout.title")}
          description={t("payoutAccounts.selectHint")}
          readOnly={!editable}
          disabled={!editable || busy}
          onSelect={(payoutAccountId) => void selectAccount(payoutAccountId)}
        />
      ) : (
        <p className="text-sm text-muted-foreground">
          {t("workspace.payout.empty")}
        </p>
      )}
      {account ? (
        <div className="rounded-lg bg-muted/50 p-3">
          <PayoutAccountDetails account={account} />
        </div>
      ) : payout.selectedPayoutAccountId ? (
        <p className="text-sm text-muted-foreground">
          {t("workspace.payout.unavailable")}
        </p>
      ) : null}
      {canCreateAccount && (
        <PayoutAccountCreateForm
          partnershipId={partnershipId}
          organizationId={organizationId}
          onCreated={() => void refresh()}
        />
      )}
      <ClaimErrorAlert error={error} />
      {editable && (
        <div className="grid gap-2 border-t border-border pt-4">
          <Button
            type="button"
            data-testid="partner-claim-save"
            data-draft-status={draft?.status ?? "none"}
            disabled={busy}
            aria-busy={busy}
            className={claimPrimaryActionClass}
            onClick={() => void saveDraft()}
          >
            {busy && (
              <LoaderCircleIcon
                aria-hidden
                className="size-4 motion-safe:animate-spin"
              />
            )}
            {t(busy ? "workspace.saving" : "workspace.save")}
          </Button>
          {!draft && (
            <p className="text-xs text-muted-foreground">
              {t("workspace.saveGuidance")}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
