"use client";

import { useTranslations } from "@greendex/i18n/client";

export function StaffInvitationManagementShapeSkeleton() {
  const t = useTranslations("organizations");
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <span className="sr-only">{t("loading.staff")}</span>
      <div aria-hidden="true" className="grid gap-4 motion-safe:animate-pulse">
        <div className="h-6 w-40 max-w-full rounded-sm bg-muted" />
        <div className="grid gap-1.5">
          <div className="h-4 w-12 rounded-sm bg-muted" />
          <div className="h-4 w-52 max-w-full rounded-sm bg-muted" />
        </div>
        <div className="h-10 w-36 max-w-full rounded-lg bg-muted" />
      </div>
    </div>
  );
}
