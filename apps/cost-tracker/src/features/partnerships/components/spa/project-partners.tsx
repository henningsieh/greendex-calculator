"use client";
import { useTranslations } from "@greendex/i18n/client";
import { useQuery } from "@tanstack/react-query";

import { useReadyOrganizationContext } from "@/features/organizations/organization-switch";
import {
  Disclosure,
  LoadError,
} from "@/features/participations/components/spa/panel-controls";
import {
  type Hosted,
  workspacePolicy,
} from "@/features/participations/components/spa/workspace-data";
import { authClient } from "@/lib/auth-client";
import { orpcQuery } from "@/lib/orpc/orpc";
import { DateValue } from "@/ui-sdk/data-value";

import { invitationStatus } from "./invitation-status";
import { OrganizationPicker } from "./organization-picker";
import {
  CloseInvitationButton,
  InvitePartnerForm,
  RemovePartnerButton,
  useAssignPartner,
  useCreatePartnerInvitation,
} from "./partnership-action-controls";
import { ProjectPartnersSkeleton } from "./project-partners-skeleton";
import { usePartnershipAction } from "./use-partnership-action";

export function Partners({ project }: { project: Hosted }) {
  const t = useTranslations("partnerships");
  const context = useReadyOrganizationContext();
  const allowed = (action: "create" | "delete") =>
    !!context?.role &&
    authClient.organization.checkRolePermission({
      role: context.role,
      permissions: { projectPartnership: [action] },
    });
  const create = allowed("create");
  const remove = allowed("delete");
  const action = usePartnershipAction();
  return (
    <>
      {create && context && (
        <div
          key={JSON.stringify([context.organizationId, context.role, project.id])}
        >
          {!project.archived && (
            <Disclosure
              title={t("manager.assignExisting")}
              testId="assign-partner"
            >
              <Assign project={project} hostingId={context.organizationId} />
            </Disclosure>
          )}
          <SetupDisclosure project={project} />
        </div>
      )}
      {!project.partnerOrganizations.length && <p>{t("manager.none")}</p>}
      <ul className="divide-y divide-border">
        {project.partnerOrganizations.map((item) => (
          <li key={item.id} className="py-3">
            <p className="font-medium">{item.organizationName}</p>
            <DateValue value={item.assignedAt} />
            {remove && !project.archived && (
              <RemovePartnerButton
                action={action}
                id={item.id}
                organization={item.organizationName}
                project={project.name}
                testId="remove-project-partnership"
              />
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

function Assign({ project, hostingId }: { project: Hosted; hostingId: string }) {
  const action = useAssignPartner(usePartnershipAction());
  return (
    <OrganizationPicker
      hostingId={hostingId}
      assigned={
        new Set(
          project.partnerOrganizations.map(
            ({ organizationId }) => organizationId,
          ),
        )
      }
      pending={action.isPending}
      onAssign={(organizationId) =>
        void action.assign({ projectId: project.id, organizationId })
      }
    />
  );
}

function SetupDisclosure({ project }: { project: Hosted }) {
  const t = useTranslations("partnerships");
  const invitation = useCreatePartnerInvitation();
  return (
    <Disclosure
      title={t("setup.title")}
      testId="setup-links"
      resetOnClose
      onOpenChange={(open) => {
        if (!open) invitation.reset();
      }}
    >
      <Setup project={project} invitation={invitation} />
    </Disclosure>
  );
}

function Setup({
  project,
  invitation,
}: {
  project: Hosted;
  invitation: ReturnType<typeof useCreatePartnerInvitation>;
}) {
  const t = useTranslations("partnerships");
  const links = useQuery(
    orpcQuery.projectPartnerships.listSetupLinks.queryOptions(workspacePolicy),
  );
  const closure = usePartnershipAction();
  const scoped = links.data?.filter((item) => item.projectId === project.id);
  return (
    <>
      <p className="text-xs text-muted-foreground">
        {t("setup.existingLinksHint")}
      </p>
      {!project.archived && (
        <InvitePartnerForm invitation={invitation} projectId={project.id} />
      )}
      {links.isLoadingError ? (
        <LoadError query={links} />
      ) : !scoped ? (
        <ProjectPartnersSkeleton />
      ) : !scoped.length ? (
        <p>{t("setup.empty")}</p>
      ) : (
        scoped.map((item) => {
          const status = invitationStatus(item);
          return (
            <div className="space-y-1 border-t border-border pt-3" key={item.id}>
              <p>{item.recipientEmail}</p>
              <p className="text-xs text-muted-foreground">
                {t(`setup.${status}`)} · {t("setup.expires")}{" "}
                <DateValue value={item.expiresAt} />
              </p>
              {status === "open" && !project.archived && (
                <CloseInvitationButton
                  action={closure}
                  id={item.id}
                  onClosed={() => invitation.clear(item.id)}
                />
              )}
            </div>
          );
        })
      )}
      {links.isRefetchError && <LoadError query={links} />}
    </>
  );
}
