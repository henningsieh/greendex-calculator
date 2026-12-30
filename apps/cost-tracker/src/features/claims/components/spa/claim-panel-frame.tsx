"use client";

import { ClaimPanelEmpty } from "@/features/claims/components/spa/claim-panel-empty";
import { resolvePanels } from "@/features/shell/panel-registry";

export function ClaimPanelFrame({
  partnershipId,
}: {
  partnershipId: string | null;
}) {
  const panel = resolvePanels("claim").find(
    (candidate) => candidate.id === "review",
  );
  if (!panel) return null;
  if (!partnershipId) return <ClaimPanelEmpty />;
  return (
    <div
      className={panel.panelClassName}
      data-claim-panel={panel.id}
      data-claim-panel-label={panel.labelKey}
    >
      {panel.render(partnershipId)}
    </div>
  );
}
