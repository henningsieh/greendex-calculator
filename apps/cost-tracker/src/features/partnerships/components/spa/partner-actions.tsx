"use client";

import { useTranslations } from "@greendex/i18n/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLayoutEffect, useRef, useState } from "react";

import {
  isOrganizationSwitchBlocked,
  useReadyOrganizationContext,
} from "@/features/organizations/organization-switch";
import {
  Disclosure,
  LoadError,
  primary,
} from "@/features/participations/components/spa/panel-controls";
import { workspacePolicy } from "@/features/participations/components/spa/workspace-data";
import { useHydrated } from "@/hooks/use-hydrated";
import { authClient } from "@/lib/auth-client";
import { useRouter } from "@/lib/i18n/routing";
import { orpcQuery } from "@/lib/orpc/orpc";
import type { Outputs } from "@/lib/orpc/router";
import { DateValue } from "@/ui-sdk/data-value";
import { ListButton } from "@/ui-sdk/list-controls";

import { invitationStatus } from "./invitation-status";
import { OrganizationPicker } from "./organization-picker";
import {
  PartnerActionProjectPicker,
  useHostedProjectOptions,
} from "./partner-action-project-picker";
import { PartnerActionsSkeleton } from "./partner-actions-skeleton";
import { PartnersRowsSkeleton } from "./partners-skeleton";
import {
  CloseInvitationButton,
  InvitePartnerForm,
  type PartnershipAction,
  RemovePartnerButton,
  useAssignPartner,
  useCreatePartnerInvitation,
} from "./partnership-action-controls";
import { usePartnershipAction } from "./use-partnership-action";

type Assignment = Outputs["projectPartnerships"]["list"][number];

export function PartnerActions({
  partnerId,
  invitationId,
  onDismiss,
}: {
  partnerId: string | null;
  invitationId: string | null;
  onDismiss: () => void;
}) {
  const context = useReadyOrganizationContext({ allowBackgroundRefetch: true });
  const role = context?.role;
  if (!context || !role) return <PartnerActionsSkeleton />;
  const create = authClient.organization.checkRolePermission({
    role,
    permissions: { projectPartnership: ["create"] },
  });
  const remove = authClient.organization.checkRolePermission({
    role,
    permissions: { projectPartnership: ["delete"] },
  });
  const scope = JSON.stringify([context.userId, context.organizationId, role]);

  if (invitationId && create) {
    return (
      <InvitationDetails
        key={scope + invitationId}
        id={invitationId}
        onDismiss={onDismiss}
      />
    );
  }
  if (partnerId && (create || remove)) {
    return (
      <PartnerRecordActions
        key={scope + partnerId}
        partnerId={partnerId}
        hostingId={context.organizationId}
        canAssign={create}
        canRemove={remove}
      />
    );
  }
  if (!partnerId && !invitationId && create) {
    return <InboxActions key={scope} hostingId={context.organizationId} />;
  }
  return null;
}

function InboxActions({ hostingId }: { hostingId: string }) {
  const t = useTranslations("partnerships");
  const createInvitationLink = useCreatePartnerInvitation();
  const assignment = usePartnershipAction();
  return (
    <>
      <Disclosure
        title={t("setup.invite")}
        testId="partners-invite-toggle"
        disabled={createInvitationLink.isPending}
        resetOnClose
        onOpenChange={(open) => {
          if (!open) createInvitationLink.reset();
        }}
      >
        <InvitePartner invitation={createInvitationLink} />
      </Disclosure>
      <Disclosure
        title={t("manager.assignExisting")}
        testId="partners-assign-toggle"
        resetOnClose
      >
        <InboxAssignment hostingId={hostingId} assignment={assignment} />
      </Disclosure>
    </>
  );
}

function InvitePartner({
  invitation,
}: {
  invitation: ReturnType<typeof useCreatePartnerInvitation>;
}) {
  const t = useTranslations("partnerships");
  const projects = useHostedProjectOptions();
  const [selectedId, setProjectId] = useState<string | null>(null);
  const projectId =
    projects.data?.find(({ id }) => id === selectedId)?.id ?? null;

  return (
    <>
      <p className="text-xs text-muted-foreground">
        {t("setup.existingLinksHint")}
      </p>
      <PartnerActionProjectPicker
        query={projects}
        kind="invite"
        projectId={projectId}
        onChange={(id) => {
          invitation.reset();
          setProjectId(id);
        }}
        pending={invitation.isPending}
      />
      {!!projects.data?.length && (
        <InvitePartnerForm
          workspace
          invitation={invitation}
          projectId={projectId}
        />
      )}
    </>
  );
}

function InboxAssignment({
  hostingId,
  assignment,
}: {
  hostingId: string;
  assignment: PartnershipAction;
}) {
  const list = useQuery(
    orpcQuery.projectPartnerships.list.queryOptions(workspacePolicy),
  );
  if (list.isLoadingError) return <LoadError query={list} />;
  if (!list.data) return <PartnerActionsSkeleton />;
  return (
    <>
      <AssignPartner
        hostingId={hostingId}
        assignments={list.data}
        action={assignment}
      />
      {list.isRefetchError && <LoadError query={list} />}
    </>
  );
}

function AssignPartner({
  hostingId,
  assignments,
  partnerId,
  action,
}: {
  hostingId: string;
  assignments: readonly Assignment[];
  partnerId?: string;
  action: PartnershipAction;
}) {
  const t = useTranslations("partnerships");
  const projects = useHostedProjectOptions();
  const [selectedId, setProjectId] = useState<string | null>(null);
  const assignment = useAssignPartner(action);
  const excluded = partnerId
    ? new Set(assignments.map(({ projectId }) => projectId))
    : undefined;
  const projectId =
    projects.data?.find(({ id }) => id === selectedId && !excluded?.has(id))
      ?.id ?? null;

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <PartnerActionProjectPicker
        query={projects}
        excluded={excluded}
        kind="assign"
        projectId={projectId}
        onChange={setProjectId}
        pending={action.isPending}
      />
      {projectId &&
        (partnerId ? (
          <ListButton
            className={primary}
            data-testid="assign-submit"
            disabled={action.isPending}
            aria-busy={action.isPending}
            onClick={() =>
              void assignment.assign({ projectId, organizationId: partnerId })
            }
          >
            {t(action.isPending ? "manager.assigning" : "manager.assign")}
          </ListButton>
        ) : (
          <OrganizationPicker
            key={projectId}
            hostingId={hostingId}
            assigned={
              new Set(
                assignments
                  .filter((entry) => entry.projectId === projectId)
                  .map((entry) => entry.organizationId),
              )
            }
            pending={action.isPending}
            onAssign={(organizationId) =>
              void assignment.assign({ projectId, organizationId })
            }
            workspace
          />
        ))}
    </div>
  );
}

function PartnerRecordActions({
  hostingId,
  partnerId,
  canAssign,
  canRemove,
}: {
  hostingId: string;
  partnerId: string;
  canAssign: boolean;
  canRemove: boolean;
}) {
  const t = useTranslations("partnerships");
  const router = useRouter();
  const client = useQueryClient();
  const hydrated = useHydrated();
  const listOptions = orpcQuery.projectPartnerships.list.queryOptions({
    ...workspacePolicy,
    enabled: hydrated,
  });
  const list = useQuery(listOptions);
  const { data, isError, fetchStatus } = list;
  const action = usePartnershipAction();
  const pendingRemoval = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);

  useLayoutEffect(() => {
    if (!pendingRemoval.current || action.isPending) return;
    if (isOrganizationSwitchBlocked(client)) {
      pendingRemoval.current = false;
      return;
    }
    if (isError || fetchStatus !== "idle" || !data) return;

    const refreshed = client.getQueryState(listOptions.queryKey);
    if (
      refreshed?.status !== "success" ||
      refreshed.isInvalidated ||
      refreshed.fetchStatus !== "idle" ||
      refreshed.data !== data
    ) {
      return;
    }

    if (data.some((entry) => entry.organizationId === partnerId)) {
      if (!heading.current) return;
      pendingRemoval.current = false;
      heading.current.focus();
    } else {
      pendingRemoval.current = false;
      router.replace("/app/partners");
    }
  }, [
    action.isPending,
    client,
    data,
    fetchStatus,
    isError,
    listOptions.queryKey,
    partnerId,
    router,
  ]);

  if (isError) return <LoadError query={list} />;
  if (!data) return <PartnersRowsSkeleton />;
  const assignments = data.filter((entry) => entry.organizationId === partnerId);
  const partner = assignments[0];
  if (!partner) {
    return (
      <p
        data-testid="partner-actions-unavailable"
        className="text-sm text-muted-foreground"
      >
        {t("workspace.unavailable")}
      </p>
    );
  }
  const removable = canRemove
    ? assignments.filter((entry) => !entry.costTrackerArchived)
    : [];

  return (
    <div className="flex flex-col gap-5">
      <h3 ref={heading} tabIndex={-1} className="font-semibold wrap-anywhere">
        {partner.organizationName}
      </h3>
      {canAssign && (
        <section className="flex flex-col gap-2">
          <h4 className="font-medium">{t("actionsWorkspace.assignTitle")}</h4>
          <AssignPartner
            hostingId={hostingId}
            assignments={assignments}
            partnerId={partnerId}
            action={action}
          />
        </section>
      )}
      {removable.length > 0 && (
        <section>
          <h4 className="font-medium">{t("actionsWorkspace.removeHeading")}</h4>
          <ul className="divide-y divide-border">
            {removable.map((entry) => (
              <li
                key={entry.id}
                className="flex items-center justify-between gap-2 py-2"
              >
                <span className="min-w-0 wrap-anywhere">{entry.projectName}</span>
                <RemovePartnerButton
                  action={action}
                  id={entry.id}
                  organization={entry.organizationName}
                  project={entry.projectName}
                  testId={`remove-partner-${entry.projectId}`}
                  workspace
                  onRefreshed={() => {
                    pendingRemoval.current = true;
                  }}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function InvitationDetails({
  id,
  onDismiss,
}: {
  id: string;
  onDismiss: () => void;
}) {
  const t = useTranslations("partnerships");
  const links = useQuery(
    orpcQuery.projectPartnerships.listSetupLinks.queryOptions(workspacePolicy),
  );
  const action = usePartnershipAction();
  if (links.isLoadingError) return <LoadError query={links} />;
  if (!links.data) return <PartnerActionsSkeleton />;
  const invitation = links.data.find((item) => item.id === id);
  if (!invitation) return <p>{t("actionsWorkspace.invitationUnavailable")}</p>;
  const status = invitationStatus(invitation);
  return (
    <section
      data-testid="invitation-details"
      data-status={status}
      className="flex min-w-0 flex-col items-start gap-3"
    >
      <h3 className="font-semibold">{t("actionsWorkspace.invitationDetails")}</h3>
      <dl className="grid gap-1">
        <dt>{t("setup.recipientEmail")}</dt>
        <dd className="wrap-anywhere text-muted-foreground">
          {invitation.recipientEmail}
        </dd>
        <dt>{t("setup.hostedProject")}</dt>
        <dd className="wrap-anywhere text-muted-foreground">
          {invitation.projectName}
        </dd>
        <dt>{t("setup.status")}</dt>
        <dd className="text-muted-foreground">{t(`setup.${status}`)}</dd>
        <dt>{t("setup.expires")}</dt>
        <dd className="text-muted-foreground">
          <DateValue value={invitation.expiresAt} />
        </dd>
      </dl>
      {status === "open" && !invitation.costTrackerArchived && (
        <CloseInvitationButton
          action={action}
          id={id}
          testId="close-invitation"
          onClosed={onDismiss}
        />
      )}
      {links.isRefetchError && <LoadError query={links} />}
    </section>
  );
}
