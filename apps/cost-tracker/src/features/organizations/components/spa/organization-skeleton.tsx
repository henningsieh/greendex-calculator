"use client";

import { useTranslations } from "@greendex/i18n/client";

export function OrganizationSectionSkeleton() {
  const t = useTranslations("organizations");
  return (
    <div className="grid gap-4">
      <span className="sr-only">{t("loading.label")}</span>
      <div aria-hidden="true" className="grid max-w-2xl gap-4">
        <div className="h-10 animate-pulse rounded-lg bg-muted" />
        <div className="h-10 max-w-xs animate-pulse rounded-lg bg-muted" />
        <div className="h-10 w-36 max-w-full animate-pulse rounded-lg bg-muted" />
      </div>
    </div>
  );
}
