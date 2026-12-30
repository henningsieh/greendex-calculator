"use client";

import { useTranslations } from "@greendex/i18n/client";
import { zodResolver } from "@hookform/resolvers/zod";
import { Input } from "@ui-sdk/react/input";
import { LoaderCircleIcon } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";

import {
  ClaimField,
  claimInputClass,
  claimPrimaryActionClass,
} from "@/features/claims/components/spa/claim-form-controls";
import type { PayoutAccountCreateValues } from "@/features/claims/types";
import { PayoutAccountCreateSchema } from "@/features/claims/validation-schemas";
import { useOrganizationSwitchBlocked } from "@/features/organizations/organization-switch";
import { useNotifications } from "@/features/shell/components/notifications";
import { getORPCErrorPresentation } from "@/lib/orpc/error-message";
import {
  ErrorPresentation,
  FieldErrorMessage,
} from "@/lib/orpc/error-presentation";
import { ListButton } from "@/ui-sdk/list-controls";

import {
  useCreatePayoutAccount,
  type PayoutAccount,
} from "./use-payout-accounts";

type PayoutFieldName = keyof PayoutAccountCreateValues;
const fieldNames = new Set<PayoutFieldName>(["accountHolder", "iban", "bic"]);

function fieldIssueMap(error: unknown) {
  const issues = getORPCErrorPresentation(error).issues ?? [];
  const mapped = new Map<PayoutFieldName, string>();
  for (const issue of issues) {
    const field = issue.path[0];
    if (typeof field === "string" && fieldNames.has(field as PayoutFieldName))
      mapped.set(field as PayoutFieldName, issue.id);
  }
  return { mapped, unmapped: issues.length !== mapped.size };
}

export function PayoutAccountCreateForm({
  partnershipId,
  organizationId,
  onCreated,
}: {
  partnershipId: string;
  organizationId: string;
  onCreated?: (account: PayoutAccount) => void;
}) {
  const t = useTranslations("claims");
  const notifications = useNotifications();
  const switchBlocked = useOrganizationSwitchBlocked();
  const create = useCreatePayoutAccount(partnershipId, organizationId);
  const [pending, setPending] = useState(false);
  const [formError, setFormError] = useState<unknown>(null);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    setFocus,
    formState: { errors },
  } = useForm<PayoutAccountCreateValues>({
    mode: "onTouched",
    defaultValues: { accountHolder: "", iban: "", bic: "" },
    resolver: zodResolver(PayoutAccountCreateSchema),
  });
  const disabled = pending || switchBlocked;

  const submit = handleSubmit(async (values) => {
    if (pending || switchBlocked) return;
    setPending(true);
    setFormError(null);
    try {
      const created = await create.mutateAsync({ partnershipId, ...values });
      reset();
      onCreated?.(created);
      notifications.show(t("payoutAccounts.createSuccess"));
    } catch (error) {
      const { mapped, unmapped } = fieldIssueMap(error);
      let first: PayoutFieldName | null = null;
      for (const [field, message] of mapped) {
        if (!first) first = field;
        setError(field, { type: "server", message });
      }
      if (first) setFocus(first);
      if (!mapped.size || unmapped) setFormError(error);
    } finally {
      setPending(false);
    }
  });

  return (
    <form
      noValidate
      aria-busy={pending || undefined}
      data-testid="payout-account-form"
      className="grid gap-3 rounded-xl border border-border bg-card p-4"
      onSubmit={(event) => void submit(event)}
    >
      <div className="grid gap-1">
        <h3 className="text-sm font-semibold">
          {t("payoutAccounts.createTitle")}
        </h3>
        <p className="text-xs text-muted-foreground">
          {t("payoutAccounts.createDescription")}
        </p>
      </div>
      <ClaimField
        id="payout-account-holder"
        label={t("payoutAccounts.fields.accountHolder")}
        required
        error={
          errors.accountHolder?.message && (
            <FieldErrorMessage message={errors.accountHolder.message} />
          )
        }
        errorDataKey={errors.accountHolder?.message}
        errorTestId="payout-account-holder-error"
      >
        {(props) => (
          <Input
            {...props}
            {...register("accountHolder")}
            className={claimInputClass}
            autoComplete="off"
            maxLength={200}
            disabled={disabled}
          />
        )}
      </ClaimField>
      <ClaimField
        id="payout-account-iban"
        label={t("payoutAccounts.fields.iban")}
        required
        error={
          errors.iban?.message && (
            <FieldErrorMessage message={errors.iban.message} />
          )
        }
        errorDataKey={errors.iban?.message}
        errorTestId="payout-account-iban-error"
      >
        {(props) => (
          <Input
            {...props}
            {...register("iban")}
            className={`${claimInputClass} font-mono uppercase`}
            autoComplete="off"
            spellCheck={false}
            disabled={disabled}
          />
        )}
      </ClaimField>
      <ClaimField
        id="payout-account-bic"
        label={t("payoutAccounts.fields.bicOptional")}
        required={false}
        error={
          errors.bic?.message && (
            <FieldErrorMessage message={errors.bic.message} />
          )
        }
        errorDataKey={errors.bic?.message}
        errorTestId="payout-account-bic-error"
      >
        {(props) => (
          <Input
            {...props}
            {...register("bic")}
            className={`${claimInputClass} font-mono uppercase`}
            autoComplete="off"
            spellCheck={false}
            disabled={disabled}
          />
        )}
      </ClaimField>
      {formError !== null && (
        <div
          role="alert"
          data-testid="payout-account-form-error"
          className="text-xs text-destructive"
        >
          <ErrorPresentation error={formError} />
        </div>
      )}
      <ListButton
        type="submit"
        data-testid="payout-account-create"
        className={claimPrimaryActionClass}
        disabled={disabled}
        aria-busy={pending || undefined}
      >
        {pending && (
          <LoaderCircleIcon
            aria-hidden
            className="size-4 motion-safe:animate-spin"
          />
        )}
        {t(pending ? "payoutAccounts.creating" : "payoutAccounts.create")}
      </ListButton>
    </form>
  );
}
