"use client";

import { useLocale, useTranslations } from "@greendex/i18n/client";
import { useState } from "react";

import { spaPartnerPath } from "@/app/paths";
import { LoadError } from "@/features/participations/components/spa/panel-controls";
import { Link } from "@/lib/i18n/routing";
import { cn } from "@/lib/utils";
import { CountryValue } from "@/ui-sdk/country-value";
import { Count } from "@/ui-sdk/data-value";
import { ListSearch } from "@/ui-sdk/list-controls";

import { usePartners } from "./partners-data";
import { partnersContextClass, PartnersRowsSkeleton } from "./partners-skeleton";

export function PartnersContext({ partnerId }: { partnerId: string | null }) {
  const locale = useLocale();
  const t = useTranslations("partnerships");
  const [search, setSearch] = useState("");
  const query = usePartners();
  const term = search.trim().toLocaleLowerCase(locale);
  const collator = new Intl.Collator(locale, { sensitivity: "base" });
  const matches = (name: string) => name.toLocaleLowerCase(locale).includes(term);
  const partners = query.data
    ?.filter(
      ({ name, projects }) =>
        matches(name) || projects.some(({ projectName }) => matches(projectName)),
    )
    .sort((a, b) => collator.compare(a.name, b.name) || a.id.localeCompare(b.id));

  return (
    <div
      data-shell-region="context"
      className={cn(partnersContextClass, partnerId && "max-md:hidden")}
    >
      <div className="shrink-0 space-y-3 p-3">
        <header className="flex items-center justify-between gap-2 px-1">
          <h2 className="text-sm font-semibold">
            {t("partnerOrganizations.page.title")}
          </h2>
          {partners && !query.isError && (
            <span
              aria-live="polite"
              aria-label={t("workspace.resultCount", { count: partners.length })}
              data-testid="partners-result-count"
              data-count={partners.length}
              className="rounded-full bg-muted px-2 text-muted-foreground"
            >
              <Count value={partners.length} />
            </span>
          )}
        </header>
        <ListSearch
          label={t("workspace.search")}
          clearLabel={t("workspace.clearSearch")}
          testId="partners-search"
          value={search}
          onChange={setSearch}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {query.isError ? (
          <LoadError query={query} />
        ) : !partners ? (
          <PartnersRowsSkeleton />
        ) : partners.length === 0 ? (
          <p
            data-testid={
              query.data?.length
                ? "partners-no-results"
                : "partners-network-empty"
            }
            className="px-1 py-3 text-sm text-muted-foreground"
          >
            {t(
              query.data?.length
                ? "workspace.noResults"
                : "workspace.networkEmpty",
            )}
          </p>
        ) : (
          <ul className="divide-y divide-border/60">
            {partners.map((partner) => (
              <li key={partner.id} className="py-1">
                <Link
                  href={spaPartnerPath(partner.id)}
                  aria-current={partner.id === partnerId ? "page" : undefined}
                  data-testid={`partner-row-${partner.id}`}
                  data-project-count={partner.projects.length}
                  className="flex min-w-0 flex-col gap-1 rounded-lg p-2 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:bg-primary/10"
                >
                  <span
                    title={partner.name}
                    className="truncate text-sm font-semibold"
                  >
                    {partner.name}
                  </span>
                  <span className="flex min-w-0 items-center justify-between gap-2 text-xs text-muted-foreground">
                    <CountryValue truncate code={partner.country} />
                    <span className="shrink-0">
                      {t("workspace.projectCount", {
                        count: partner.projects.length,
                      })}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
