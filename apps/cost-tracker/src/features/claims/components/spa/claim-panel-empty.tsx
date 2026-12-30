"use client";

import { useTranslations } from "@greendex/i18n/client";

export function ClaimPanelEmpty() {
  const t = useTranslations("claims.review");
  return (
    <p
      data-testid="claim-reviews-panel-empty"
      className="text-sm text-muted-foreground"
    >
      {t("panelEmpty")}
    </p>
  );
}
