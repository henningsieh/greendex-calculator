"use client";

import { useTranslations } from "@greendex/i18n/client";
import { Button } from "@ui-sdk/react/button";

export function ErrorState({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations("projects.dashboard");
  return (
    <div
      data-testid="spa-error"
      className="rounded-2xl border border-destructive/40 bg-card p-5 shadow-sm"
    >
      <p className="text-sm font-semibold text-card-foreground">
        {t("errorTitle")}
      </p>
      <Button
        data-testid="spa-retry"
        onClick={onRetry}
        className="mt-3 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        {t("retry")}
      </Button>
    </div>
  );
}
