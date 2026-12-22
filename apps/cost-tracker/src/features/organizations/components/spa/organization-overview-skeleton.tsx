"use client";

import { useTranslations } from "@greendex/i18n/client";

export function OrganizationOverviewShapeSkeleton() {
  const t = useTranslations("organizations");
  return (
    <>
      <span className="sr-only">{t("loading.label")}</span>
      <div
        aria-hidden="true"
        className="grid gap-4 rounded-xl border border-border bg-card p-4 motion-safe:animate-pulse @sm/work:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="h-7 w-24 rounded-sm bg-muted" />
          <div className="h-10 w-36 rounded-lg bg-muted" />
        </div>
        <div className="grid gap-1">
          <div className="h-5 w-24 rounded-sm bg-muted" />
          <div className="h-5 w-40 rounded-sm bg-muted" />
        </div>
        <div className="grid gap-1">
          <div className="h-5 w-32 rounded-sm bg-muted" />
          <div className="h-5 w-24 rounded-sm bg-muted" />
        </div>
      </div>
    </>
  );
}
