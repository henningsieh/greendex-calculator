"use client";

import { useTranslations } from "@greendex/i18n/client";

export function OrganizationCardSkeleton() {
  return (
    <div className="grid max-w-2xl gap-5 rounded-xl border border-border bg-card p-4 @sm/work:p-6">
      <div className="grid gap-1.5">
        <div className="h-4 w-32 rounded-sm bg-muted" />
        <div className="h-10 w-full rounded-lg bg-muted" />
      </div>
      <div className="grid gap-1.5">
        <div className="h-4 w-40 rounded-sm bg-muted" />
        <div className="h-10 w-full max-w-xs rounded-lg bg-muted" />
      </div>
      <div className="h-10 w-36 max-w-full rounded-lg bg-muted" />
    </div>
  );
}

export function OrganizationSectionSkeleton() {
  const t = useTranslations("organizations");
  return (
    <div className="grid gap-4">
      <span className="sr-only">{t("loading.label")}</span>
      <div aria-hidden="true" className="motion-safe:animate-pulse">
        <OrganizationCardSkeleton />
      </div>
    </div>
  );
}

export function OrganizationTeamSectionSkeleton() {
  const t = useTranslations("organizations");
  return (
    <div className="grid gap-4">
      <span className="sr-only">{t("loading.staff")}</span>
      <div aria-hidden="true" className="grid gap-4 motion-safe:animate-pulse">
        <div className="flex gap-6 border-b border-border pb-3">
          <div className="h-5 w-20 rounded-sm bg-muted" />
          <div className="h-5 w-36 rounded-sm bg-muted" />
        </div>
        <div className="h-4 w-80 max-w-full rounded-sm bg-muted" />
        <div className="divide-y divide-border rounded-xl border border-border bg-card px-4">
          {[0, 1, 2].map((index) => (
            <div
              key={index}
              className="flex items-center justify-between gap-3 py-4"
            >
              <div className="grid min-w-0 flex-1 gap-1.5">
                <div className="h-4 w-32 max-w-full rounded-sm bg-muted" />
                <div className="h-4 w-48 max-w-full rounded-sm bg-muted" />
              </div>
              <div className="h-6 w-16 shrink-0 rounded-full bg-muted" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
