"use client";

import { useOrganizationPanel } from "@/features/organizations/components/spa/organization-panel-context";
import { OrganizationSettings } from "@/features/organizations/components/spa/organization-settings";
import { OrganizationSettingsShapeSkeleton } from "@/features/organizations/components/spa/organization-settings-skeleton";
import { AsyncRegion } from "@/ui-sdk/async-region";

export function OrganizationPanel() {
  const panel = useOrganizationPanel();
  if (!panel?.organizationId) return null;
  return (
    <AsyncRegion fallback={<OrganizationSettingsShapeSkeleton />}>
      <OrganizationSettings
        key={panel.organizationId}
        activeOrganizationId={panel.organizationId}
      />
    </AsyncRegion>
  );
}
