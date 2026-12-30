"use client";

import { useTranslations } from "@greendex/i18n/client";

import type { PayoutAccount } from "./use-payout-accounts";

export function PayoutAccountDetails({
  account,
  testId,
  testIds = {
    holder: "payout-account-holder",
    iban: "payout-account-iban",
    bic: "payout-account-bic",
  },
}: {
  account: Pick<PayoutAccount, "accountHolder" | "iban" | "bic">;
  testId?: string;
  testIds?: { holder: string; iban: string; bic: string };
}) {
  const t = useTranslations("claims");
  return (
    <dl
      className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm"
      data-testid={testId}
    >
      <dt className="text-muted-foreground">
        {t("payoutAccounts.fields.accountHolder")}
      </dt>
      <dd
        className="min-w-0 font-medium wrap-anywhere"
        data-testid={testIds.holder}
        data-account-holder={account.accountHolder}
      >
        {account.accountHolder}
      </dd>
      <dt className="text-muted-foreground">{t("payoutAccounts.fields.iban")}</dt>
      <dd
        className="font-mono text-xs wrap-anywhere text-foreground tabular-nums select-all"
        data-testid={testIds.iban}
        data-account-iban={account.iban}
        data-iban={account.iban}
      >
        {account.iban}
      </dd>
      <dt className="text-muted-foreground">{t("payoutAccounts.fields.bic")}</dt>
      <dd
        className="font-mono text-xs wrap-anywhere text-foreground"
        data-testid={testIds.bic}
        data-account-bic={account.bic ?? ""}
        data-bic={account.bic ?? ""}
      >
        {account.bic ?? "—"}
      </dd>
    </dl>
  );
}
