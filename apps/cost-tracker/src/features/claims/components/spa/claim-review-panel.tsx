"use client";

import { useTranslations } from "@greendex/i18n/client";

import { resolvePanels } from "@/features/shell/panel-registry";

export function ClaimReviewPanel({ partnershipId }: { partnershipId: string }) {
  const t = useTranslations("claims");
  const [panel] = resolvePanels("claim");
  if (!panel) return null;
  return (
    <div
      data-testid="claim-review-panel-placeholder"
      data-panel-id={panel.id}
      data-partnership-id={partnershipId}
      className={panel.panelClassName}
    >
      <h2 className="text-base font-semibold" data-message={panel.labelKey}>
        {t(panel.labelKey)}
      </h2>
    </div>
  );
}
