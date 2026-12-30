"use client";

import { useTranslations } from "@greendex/i18n/client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@ui-sdk/react/button";
import { Input } from "@ui-sdk/react/input";
import { LoaderCircleIcon } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";

import {
  ClaimErrorAlert,
  ClaimField,
  ClaimSelectField,
  claimInputClass,
  claimPrimaryActionClass,
  claimSectionClass,
} from "@/features/claims/components/spa/claim-form-controls";
import { payoutIssueField } from "@/features/claims/components/spa/partner-claim-state";
import type {
  PartnerClaim,
  PartnerClaimPayout,
  PayoutAccountCreateValues,
} from "@/features/claims/types";
import { PayoutAccountCreateSchema } from "@/features/claims/validation-schemas";
import { useNotifications } from "@/features/shell/components/notifications";
import { getORPCErrorPresentation } from "@/lib/orpc/error-message";
import { FieldErrorMessage } from "@/lib/orpc/error-presentation";
import { orpc, orpcQuery } from "@/lib/orpc/orpc";

export function PartnerClaimPayout({
  partnershipId,
  draft,
  payout,
  editable,
  authorized = true,
  archived = false,
  refresh,
}: {
  partnershipId: string;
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
  const {
    register,
    handleSubmit,
    reset,
    setError: setFieldError,
    formState: { errors },
  } = useForm<PayoutAccountCreateValues>({
    resolver: zodResolver(PayoutAccountCreateSchema),
    defaultValues: { accountHolder: "", iban: "", bic: "" },
  });
  const busy = pending;
  const selectedId = optimisticSelection ?? payout.selectedPayoutAccountId ?? "";
  const account = payout.accounts.find((item) => item.id === selectedId);
  const canCreateAccount = authorized && !archived;
  const input = { partnershipId };

  const addAccount = handleSubmit(async (values) => {
    if (!editable || busy) return;
    setPending(true);
    setError(null);
    try {
      await orpc.claims.createPayoutAccount({ partnershipId, ...values });
      reset();
      notifications.show(t("workspace.toast.payoutCreated"));
      await refresh();
    } catch (cause) {
      const presentation = getORPCErrorPresentation(cause);
      let mapped = false;
      for (const issue of presentation.issues ?? []) {
        const field = payoutIssueField(issue.path);
        if (field) {
          setFieldError(
            field,
            { type: "server", message: issue.id },
            { shouldFocus: !mapped },
          );
          mapped = true;
        }
      }
      if (!mapped) setError({ error: cause });
    } finally {
      setPending(false);
    }
  });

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
        <ClaimSelectField
          id="partner-claim-payout-select"
          label={t("workspace.payout.title")}
          placeholder={t("workspace.payout.selectAccount")}
          value={selectedId}
          options={payout.accounts.map((item) => ({
            value: item.id,
            label: `${item.accountHolder} · ${item.iban}`,
          }))}
          disabled={!editable || busy}
          onValueChange={(value) => void selectAccount(value)}
        />
      ) : (
        <p className="text-sm text-muted-foreground">
          {t("workspace.payout.empty")}
        </p>
      )}
      {account ? (
        <dl className="grid gap-3 rounded-lg bg-muted/50 p-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-muted-foreground">
              {t("document.accountHolder")}
            </dt>
            <dd className="font-medium wrap-anywhere">{account.accountHolder}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">
              {t("document.iban")}
            </dt>
            <dd className="font-mono wrap-anywhere">{account.iban}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">{t("document.bic")}</dt>
            <dd className="font-mono wrap-anywhere">{account.bic ?? "—"}</dd>
          </div>
        </dl>
      ) : payout.selectedPayoutAccountId ? (
        <p className="text-sm text-muted-foreground">
          {t("workspace.payout.unavailable")}
        </p>
      ) : null}
      {canCreateAccount && (
        <form
          className="grid gap-4 rounded-lg border border-border p-3"
          noValidate
          aria-label={t("workspace.payout.create")}
          onSubmit={addAccount}
        >
          <h3 className="text-sm font-medium">{t("workspace.payout.create")}</h3>
          <ClaimField
            id="partner-claim-account-holder"
            label={t("workspace.payout.accountHolder")}
            error={
              errors.accountHolder && (
                <FieldErrorMessage message={errors.accountHolder.message} />
              )
            }
          >
            {(props) => (
              <Input
                {...props}
                {...register("accountHolder")}
                className={claimInputClass}
                disabled={busy}
                autoComplete="name"
              />
            )}
          </ClaimField>
          <ClaimField
            id="partner-claim-account-iban"
            label={t("workspace.payout.iban")}
            error={
              errors.iban && <FieldErrorMessage message={errors.iban.message} />
            }
          >
            {(props) => (
              <Input
                {...props}
                {...register("iban")}
                className={`${claimInputClass} font-mono`}
                disabled={busy}
                autoComplete="off"
                spellCheck={false}
              />
            )}
          </ClaimField>
          <ClaimField
            id="partner-claim-account-bic"
            label={t("workspace.payout.bic")}
            required={false}
            error={
              errors.bic && <FieldErrorMessage message={errors.bic.message} />
            }
          >
            {(props) => (
              <Input
                {...props}
                {...register("bic")}
                className={`${claimInputClass} font-mono`}
                disabled={busy}
                autoComplete="off"
                spellCheck={false}
              />
            )}
          </ClaimField>
          <Button
            type="submit"
            data-testid="partner-claim-payout-create"
            disabled={busy}
            className={claimPrimaryActionClass}
          >
            {t("workspace.payout.create")}
          </Button>
        </form>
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
