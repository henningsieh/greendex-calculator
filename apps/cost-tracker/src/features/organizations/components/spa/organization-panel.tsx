"use client";

import { MembershipManagement } from "@/features/organizations/components/spa/membership-management";
import { MembershipManagementShapeSkeleton } from "@/features/organizations/components/spa/membership-management-skeleton";
import { useOrganizationPanel } from "@/features/organizations/components/spa/organization-panel-context";
import { OrganizationSettings } from "@/features/organizations/components/spa/organization-settings";
import { OrganizationSettingsShapeSkeleton } from "@/features/organizations/components/spa/organization-settings-skeleton";
import { StaffInvitationForm } from "@/features/organizations/components/spa/staff-invitation-form";
import { StaffInvitationFormShapeSkeleton } from "@/features/organizations/components/spa/staff-invitation-form-skeleton";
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
          <OrganizationSettings
            activeOrganizationId={organizationId}
            isCurrent={() => panel.isCurrent(selection)}
          />
        </AsyncRegion>
      );
    case "invite":
      return (
        <AsyncRegion
          key={`invite:${organizationId}`}
          fallback={<StaffInvitationFormShapeSkeleton />}
        >
          <StaffInvitationForm
            organizationId={organizationId}
            membershipRole={selection.membershipRole}
            isCurrent={() => panel.isCurrent(selection)}
            onComplete={panel.close}
          />
        </AsyncRegion>
      );
    case "manage-membership":
      return (
        <AsyncRegion
          key={`membership:${organizationId}:${selection.membershipId}`}
          fallback={<MembershipManagementShapeSkeleton />}
        >
          <MembershipManagement
            organizationId={organizationId}
            membershipId={selection.membershipId}
            actorRole={selection.membershipRole}
            isScopeMounted={panel.isScopeMounted}
            isCurrent={() => panel.isCurrent(selection)}
            onComplete={(removed) => panel.close({ restoreToWork: removed })}
            onActorChange={() => panel.clearActorSelection(organizationId)}
          />
        </AsyncRegion>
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
