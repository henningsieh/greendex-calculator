"use client";

import { useTranslations } from "@greendex/i18n/client";
import { zodResolver } from "@hookform/resolvers/zod";
import { Field, FieldError, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { LoaderCircleIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";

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

const inputClass =
  "min-h-10 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none aria-invalid:border-destructive disabled:cursor-not-allowed disabled:opacity-60";
const primaryClass =
  "w-fit bg-primary px-4 text-primary-foreground hover:bg-primary/90 disabled:opacity-50";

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
      const created = await create.mutateAsync(values);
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
      <PayoutField
        id="payout-account-holder"
        label={t("payoutAccounts.fields.accountHolder")}
        required
        error={errors.accountHolder?.message}
      >
        {(props) => (
          <Input
            {...props}
            {...register("accountHolder")}
            className={inputClass}
            autoComplete="off"
            maxLength={200}
            disabled={disabled}
          />
        )}
      </PayoutField>
      <PayoutField
        id="payout-account-iban"
        label={t("payoutAccounts.fields.iban")}
        required
        error={errors.iban?.message}
      >
        {(props) => (
          <Input
            {...props}
            {...register("iban")}
            className={`${inputClass} font-mono uppercase`}
            autoComplete="off"
            spellCheck={false}
            disabled={disabled}
          />
        )}
      </PayoutField>
      <PayoutField
        id="payout-account-bic"
        label={t("payoutAccounts.fields.bicOptional")}
        error={errors.bic?.message}
      >
        {(props) => (
          <Input
            {...props}
            {...register("bic")}
            className={`${inputClass} font-mono uppercase`}
            autoComplete="off"
            spellCheck={false}
            disabled={disabled}
          />
        )}
      </PayoutField>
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
        className={primaryClass}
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

function PayoutField({
  id,
  label,
  error,
  required = false,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  required?: boolean;
  children: (props: {
    id: string;
    "data-testid": string;
    "aria-invalid": true | undefined;
    "aria-required": boolean;
    "aria-describedby": string | undefined;
  }) => ReactNode;
}) {
  const errorId = error ? `${id}-error` : undefined;
  return (
    <Field invalid={error ? true : undefined} className="grid gap-1.5">
      <FieldLabel htmlFor={id} className="text-sm font-medium">
        {label}
        {required && (
          <span aria-hidden className="text-destructive">
            {" "}
            *
          </span>
        )}
      </FieldLabel>
      {children({
        id,
        "data-testid": id,
        "aria-invalid": error ? true : undefined,
        "aria-required": required,
        "aria-describedby": errorId,
      })}
      {error && (
        <FieldError
          id={errorId}
          role="alert"
          data-error-key={error}
          data-testid={`${id}-error`}
          className="text-xs text-destructive"
        >
          <FieldErrorMessage message={error} />
        </FieldError>
      )}
    </Field>
  );
}
