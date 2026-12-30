"use client";

import { useTranslations } from "@greendex/i18n/client";
import {
  Field,
  FieldDescription,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@ui-sdk/react/field";
import { Radio, RadioGroup, RadioIndicator } from "@ui-sdk/react/radio";

import { cn } from "@/lib/utils";
import { StatusPill } from "@/ui-sdk/status-pill";

import type { PayoutAccount } from "./use-payout-accounts";

const optionClass =
  "flex flex-1 min-w-0 items-start gap-3 rounded-xl border border-border bg-card p-3 text-start";

export function PayoutAccountSelector({
  accounts,
  selectedId,
  label,
  description,
  describedBy,
  name = "payout-account",
  readOnly = false,
  disabled = false,
  onSelect,
}: {
  accounts: readonly PayoutAccount[];
  selectedId: string | null;
  label: string;
  description?: string;
  describedBy?: string;
  name?: string;
  readOnly?: boolean;
  disabled?: boolean;
  onSelect: (payoutAccountId: string) => void;
}) {
  const t = useTranslations("claims");
  return (
    <FieldSet
      data-testid="payout-account-selector"
      aria-busy={disabled || undefined}
      className="min-w-0 space-y-2"
    >
      <FieldLegend className="text-sm font-semibold">{label}</FieldLegend>
      {description && (
        <FieldDescription className="text-xs text-muted-foreground">
          {description}
        </FieldDescription>
      )}
      <RadioGroup
        name={name}
        value={selectedId}
        disabled={disabled}
        readOnly={readOnly}
        aria-describedby={describedBy}
        data-testid="payout-account-radio-group"
        onValueChange={(value) => {
          if (value && !readOnly && !disabled) onSelect(value);
        }}
        className="grid gap-2"
      >
        {accounts.map((account) => {
          const selected = account.id === selectedId;
          return (
            <Field
              key={account.id}
              data-testid={`payout-account-${account.id}`}
              data-selected={selected ? "true" : undefined}
              data-account-holder={account.accountHolder}
              data-account-iban={account.iban}
              data-account-bic={account.bic ?? ""}
              className={cn(
                optionClass,
                selected && "border-primary bg-primary/5",
                (disabled || readOnly) && "opacity-80",
              )}
            >
              <Radio
                value={account.id}
                data-testid={`payout-account-radio-${account.id}`}
                className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border border-input bg-background text-primary data-checked:border-primary"
              >
                <RadioIndicator className="size-2 rounded-full bg-primary" />
              </Radio>
              <div className="grid min-w-0 flex-1 gap-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <FieldLabel className="min-w-0 text-sm font-medium wrap-anywhere">
                    {account.accountHolder}
                  </FieldLabel>
                  {selected && (
                    <StatusPill
                      tone="success"
                      compact
                      data-testid={`payout-account-current-${account.id}`}
                    >
                      {t("payoutAccounts.selected")}
                    </StatusPill>
                  )}
                </div>
                <dl className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                  <dt>{t("payoutAccounts.fields.iban")}</dt>
                  <dd className="font-mono wrap-anywhere text-foreground tabular-nums">
                    {account.iban}
                  </dd>
                  <dt>{t("payoutAccounts.fields.bic")}</dt>
                  <dd className="font-mono wrap-anywhere text-foreground">
                    {account.bic ?? "—"}
                  </dd>
                </dl>
              </div>
            </Field>
          );
        })}
      </RadioGroup>
    </FieldSet>
  );
}
