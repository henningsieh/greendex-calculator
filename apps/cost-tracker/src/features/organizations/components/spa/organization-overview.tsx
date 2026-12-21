"use client";

import { useLocale, useTranslations } from "@greendex/i18n/client";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Button } from "@ui-sdk/react/button";
import { useSyncExternalStore } from "react";

import { useOrganizationPanel } from "@/features/organizations/components/spa/organization-panel-context";
import { orpcQuery } from "@/lib/orpc/orpc";
import { useApiReasonText } from "@/lib/orpc/use-api-error-text";
import { getEUCountryOptions } from "@/ui-sdk/eu-country-names";

export function OrganizationOverview({
  activeOrganizationId,
}: {
  activeOrganizationId: string;
}) {
  const t = useTranslations("organizations");
  const locale = useLocale();
  const reasonText = useApiReasonText();
  const panel = useOrganizationPanel();
  const hydrated = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );
  const { data } = useSuspenseQuery(
    orpcQuery.organizations.getSettings.queryOptions({
      input: { organizationId: activeOrganizationId },
      meta: { costTrackerORPC: true },
    }),
  );
  if (data.id !== activeOrganizationId)
    return (
      <p role="alert" className="text-sm text-destructive">
        {reasonText("ORGANIZATION_CHANGED")}
      </p>
    );
  const country = getEUCountryOptions(locale).find(
    (option) => option.code === data.country,
  );

  return (
    <section className="grid gap-4 rounded-xl border border-border bg-card p-4 @sm/work:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 className="text-lg font-semibold">{t("page.overviewTitle")}</h2>
        <Button
          type="button"
          disabled={!hydrated || !panel}
          data-testid="spa-edit-organization"
          className="inline-flex min-h-10 items-center rounded-lg border border-border px-3 text-sm font-medium hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          onClick={(event) =>
            panel?.open(
              { kind: "settings", organizationId: activeOrganizationId },
              event.currentTarget,
            )
          }
        >
          {t("settings.edit")}
        </Button>
      </div>
      <dl className="grid gap-4">
        <div>
          <dt className="text-sm font-medium">{t("settings.name")}</dt>
          <dd
            data-testid="spa-organization-saved-name"
            data-value={data.name}
            className="text-sm wrap-anywhere text-muted-foreground"
          >
            {data.name}
          </dd>
        </div>
        <div>
          <dt className="text-sm font-medium">{t("settings.country")}</dt>
          <dd
            data-testid="spa-organization-saved-country"
            data-value={data.country}
            className="text-sm text-muted-foreground"
          >
            {country?.label ?? data.country}
          </dd>
        </div>
      </dl>
    </section>
  );
}
