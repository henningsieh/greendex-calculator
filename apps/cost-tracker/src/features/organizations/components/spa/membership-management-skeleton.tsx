"use client";

import { useTranslations } from "@greendex/i18n/client";

export function MembershipManagementShapeSkeleton() {
  const t = useTranslations("organizations");
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <span className="sr-only">{t("loading.staff")}</span>
      <div aria-hidden="true" className="grid gap-4 motion-safe:animate-pulse">
        <div className="h-6 w-40 max-w-full rounded-sm bg-muted" />
        <div className="h-9 w-52 max-w-full rounded-sm bg-muted" />
        <div className="h-36 w-40 max-w-full rounded-sm bg-muted" />
        <div className="h-10 w-36 max-w-full rounded-lg bg-muted" />
      </div>
    </div>
  );
}
