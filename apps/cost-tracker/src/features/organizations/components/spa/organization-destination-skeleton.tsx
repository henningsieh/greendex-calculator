"use client";

import { useTranslations } from "@greendex/i18n/client";

import { OrganizationCardSkeleton } from "@/features/organizations/components/spa/organization-skeleton";

export function OrganizationDestinationShapeSkeleton() {
  const t = useTranslations("organizations");
  return (
    <div className="@container/work h-full overflow-y-auto">
      <span className="sr-only">{t("loading.label")}</span>
      <div
        aria-hidden="true"
        className="mx-auto grid w-full max-w-3xl gap-6 p-4 motion-safe:animate-pulse @sm/work:p-6 @3xl/work:px-12"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="grid min-w-0 flex-1 basis-56 gap-2">
            <div className="h-7 w-40 rounded-md bg-muted" />
            <div className="h-4 w-72 max-w-full rounded-sm bg-muted" />
          </div>
          <div className="h-10 w-40 rounded-lg bg-muted" />
        </div>
        <div className="grid gap-4">
          <div className="flex gap-6 border-b border-border pb-3">
            <div className="h-5 w-16 rounded-sm bg-muted" />
            <div className="h-5 w-12 rounded-sm bg-muted" />
          </div>
          <OrganizationCardSkeleton />
        </div>
      </div>
    </div>
  );
}
