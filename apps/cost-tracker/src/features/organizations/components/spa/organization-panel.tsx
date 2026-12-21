"use client";

import { useOrganizationPanel } from "@/features/organizations/components/spa/organization-panel-context";
import { OrganizationSettings } from "@/features/organizations/components/spa/organization-settings";
import { OrganizationSettingsShapeSkeleton } from "@/features/organizations/components/spa/organization-settings-skeleton";
import { StaffInvitationForm } from "@/features/organizations/components/spa/staff-invitation-form";
import { StaffInvitationManagement } from "@/features/organizations/components/spa/staff-invitation-management";
import { StaffInvitationManagementShapeSkeleton } from "@/features/organizations/components/spa/staff-invitation-management-skeleton";
import { AsyncRegion } from "@/ui-sdk/async-region";

export function OrganizationPanel() {
  const panel = useOrganizationPanel();
  const selection = panel?.selection;
  if (!panel || !selection) return null;
  const organizationId = selection.organizationId;

  switch (selection.kind) {
    case "settings":
      return (
        <AsyncRegion
          key={`settings:${organizationId}`}
          fallback={<OrganizationSettingsShapeSkeleton />}
        >
          <OrganizationSettings activeOrganizationId={organizationId} />
        </AsyncRegion>
      );
    case "invite":
      return (
        <StaffInvitationForm
          key={organizationId}
          organizationId={organizationId}
          membershipRole={selection.membershipRole}
          isCurrent={() => panel.isCurrent(selection)}
          onComplete={panel.close}
        />
      );
    case "manage-invitation":
      return (
        <AsyncRegion
          key={`invitation:${organizationId}:${selection.invitationId}`}
          fallback={<StaffInvitationManagementShapeSkeleton />}
        >
          <StaffInvitationManagement
            organizationId={organizationId}
            invitationId={selection.invitationId}
            isCurrent={() => panel.isCurrent(selection)}
            onComplete={() => panel.close({ restoreToWork: true })}
          />
        </AsyncRegion>
      );
  }
}
