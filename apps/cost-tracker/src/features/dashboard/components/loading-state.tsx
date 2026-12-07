"use client";

import { useTranslations } from "@greendex/i18n/client";

export function LoadingState() {
  const t = useTranslations("projects.dashboard");
  return (
    <div
      data-testid="spa-loading"
      aria-label={t("loading")}
      className="flex flex-col gap-4"
    >
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {(["a", "b", "c", "d"] as const).map(function (key) {
          return (
            <div key={key} className="h-24 animate-pulse rounded-2xl bg-muted" />
          );
        })}
      </div>
      <div className="h-40 animate-pulse rounded-2xl bg-muted" />
    </div>
  );
}
