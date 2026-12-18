"use client";

import {
  parseOrganizationRoles,
  type OrganizationRole,
} from "@greendex/auth/permissions";
import { useTranslations } from "@greendex/i18n/client";
import {
  useMutation,
  useQueryClient,
  useSuspenseQueries,
} from "@tanstack/react-query";
import { Button } from "@ui-sdk/react/button";
import { LoaderCircleIcon, MailQuestionIcon, UsersRoundIcon } from "lucide-react";
import { useState } from "react";

import { ROLE_MESSAGE_KEYS } from "@/features/organizations/components/organization-role-labels";
import { StaffInviteAction } from "@/features/organizations/components/spa/staff-invite-action";
import {
  staffInvitationsOptions,
  staffMembersOptions,
} from "@/features/organizations/staff-query-options";
import { useConfirmation } from "@/features/shell/components/confirmation-provider";
import { useNotifications } from "@/features/shell/components/notifications";
import { orpc } from "@/lib/orpc/orpc";
import { useApiErrorText, useApiReasonText } from "@/lib/orpc/use-api-error-text";
import { EmptyState } from "@/ui-sdk/empty-state";
import { StatusPill } from "@/ui-sdk/status-pill";
import {
  UnderlineTabs,
  UnderlineTabsList,
  UnderlineTabsPanel,
  UnderlineTabsTab,
} from "@/ui-sdk/underline-tabs";

const actionClass =
  "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm font-medium wrap-anywhere whitespace-normal enabled:hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50";

function RolePills({
  role,
  label,
}: {
  role: string;
  label: (role: OrganizationRole) => string;
}) {
  return (
    <span className="flex flex-wrap gap-1.5">
      {parseOrganizationRoles(role).map((entry) => (
        <StatusPill
          key={entry}
          tone="muted"
          compact
          data-testid={`spa-staff-role-${entry}`}
          data-role={entry}
        >
          {label(entry)}
        </StatusPill>
      ))}
    </span>
  );
}

export function OrganizationTeam({
  activeOrganizationId,
  membershipRole,
}: {
  activeOrganizationId: string;
  membershipRole: string | undefined;
}) {
  const queryClient = useQueryClient();
  const t = useTranslations("organizations");
  const confirm = useConfirmation();
  const notifications = useNotifications();
  const errorText = useApiErrorText();
  const reasonText = useApiReasonText();
  const [tab, setTab] = useState<"members" | "invitations">("members");
  const [members, pending] = useSuspenseQueries({
    queries: [
      staffMembersOptions(activeOrganizationId),
      staffInvitationsOptions(activeOrganizationId),
    ],
  });
  const [pendingInvitationIds, setPendingInvitationIds] = useState(
    () => new Set<string>(),
  );
  const memberRows = members.data.members;
  const invitationRows = pending.data.invitations;
  const verifiedInvitationRows = invitationRows.filter(
    (entry) => entry.organizationId === activeOrganizationId,
  );
  const mismatched =
    memberRows.some((entry) => entry.organizationId !== activeOrganizationId) ||
    invitationRows.some((entry) => entry.organizationId !== activeOrganizationId);
  const cancel = useMutation({
    mutationFn: (invitationId: string) =>
      orpc.organizations.cancelInvitation({
        organizationId: activeOrganizationId,
        invitationId,
      }),
    onSuccess: async () => {
      notifications.show(t("team.invitationCancelled"));
      await queryClient.invalidateQueries({
        queryKey: staffInvitationsOptions(activeOrganizationId).queryKey,
      });
    },
    onError: (error) => {
      notifications.show({ type: "error", title: errorText(error) });
    },
    onSettled: (_data, _error, invitationId) => {
      setPendingInvitationIds((current) => {
        const next = new Set(current);
        next.delete(invitationId);
        return next;
      });
    },
  });

  return (
    <div className="min-w-0" data-testid="spa-organization-team">
      {mismatched && (
        <p
          role="alert"
          data-testid="spa-organization-team-mismatch"
          className="mb-4 text-sm text-destructive"
        >
          {reasonText("ORGANIZATION_CHANGED")}
        </p>
      )}
      <UnderlineTabs
        className="min-w-0"
        value={tab}
        onValueChange={(value) => {
          if (value === "members" || value === "invitations") setTab(value);
        }}
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <UnderlineTabsList
            aria-label={t("page.teamTitle")}
            className="min-w-0 grow overflow-x-auto"
          >
            <UnderlineTabsTab
              value="members"
              data-testid="spa-staff-tab-members"
              className="min-h-10 shrink-0 px-3 whitespace-nowrap"
            >
              {t("team.membersTitle")}
            </UnderlineTabsTab>
            <UnderlineTabsTab
              value="invitations"
              data-testid="spa-staff-tab-invitations"
              className="min-h-10 shrink-0 gap-2 px-3 whitespace-nowrap"
            >
              {t("team.pendingTitle")}
              <StatusPill
                tone="muted"
                compact
                data-testid="spa-staff-invitation-count"
                data-count={verifiedInvitationRows.length}
              >
                {verifiedInvitationRows.length}
              </StatusPill>
            </UnderlineTabsTab>
          </UnderlineTabsList>
          <StaffInviteAction
            activeOrganizationId={activeOrganizationId}
            membershipRole={membershipRole}
          />
        </div>

        <UnderlineTabsPanel value="members">
          {tab === "members" && (
            <div className="mt-4 grid gap-3">
              <h2 className="sr-only">{t("team.membersTitle")}</h2>
              <p className="max-w-2xl text-sm text-muted-foreground">
                {t("team.membersDescription")}
              </p>
              {memberRows.length === 0 ? (
                <EmptyState
                  icon={<UsersRoundIcon aria-hidden />}
                  title={t("team.noMembers")}
                />
              ) : (
                <ul className="divide-y divide-border rounded-xl border border-border bg-card px-4">
                  {memberRows.map((entry, index) => {
                    if (entry.organizationId !== activeOrganizationId) {
                      return (
                        <li
                          key={entry.id}
                          data-testid={`spa-staff-member-unverified-${index}`}
                          className="py-4"
                        >
                          <p className="text-sm text-muted-foreground">
                            {t("team.unverifiedRow")}
                          </p>
                        </li>
                      );
                    }
                    return (
                      <li
                        key={entry.id}
                        data-testid={`spa-staff-member-${entry.id}`}
                        className="grid gap-3 py-4 @lg/work:grid-cols-[minmax(0,1fr)_auto] @lg/work:items-center"
                      >
                        <div className="min-w-0">
                          <p
                            className="font-medium wrap-anywhere"
                            data-testid={`spa-member-name-${entry.id}`}
                          >
                            {entry.name}
                          </p>
                          <p
                            className="text-sm wrap-anywhere text-muted-foreground"
                            data-testid={`spa-member-email-${entry.id}`}
                          >
                            {entry.email}
                          </p>
                        </div>
                        <RolePills
                          role={entry.role}
                          label={(role) => t(ROLE_MESSAGE_KEYS[role])}
                        />
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </UnderlineTabsPanel>

        <UnderlineTabsPanel value="invitations">
          {tab === "invitations" && (
            <div className="mt-4 grid gap-3">
              <h2 className="sr-only">{t("team.pendingTitle")}</h2>
              <p className="max-w-2xl text-sm text-muted-foreground">
                {t("team.pendingDescription")}
              </p>
              {invitationRows.length === 0 ? (
                <EmptyState
                  icon={<MailQuestionIcon aria-hidden />}
                  title={t("team.noPending")}
                />
              ) : (
                <ul className="divide-y divide-border rounded-xl border border-border bg-card px-4">
                  {invitationRows.map((entry, index) => {
                    if (entry.organizationId !== activeOrganizationId) {
                      return (
                        <li
                          key={entry.id}
                          data-testid={`spa-staff-invitation-unverified-${index}`}
                          className="py-4"
                        >
                          <p className="text-sm text-muted-foreground">
                            {t("team.unverifiedRow")}
                          </p>
                        </li>
                      );
                    }
                    const cancelling = pendingInvitationIds.has(entry.id);
                    return (
                      <li
                        key={entry.id}
                        data-testid={`spa-staff-invitation-${entry.id}`}
                        className="grid gap-3 py-4 @lg/work:grid-cols-[minmax(0,1fr)_auto_auto] @lg/work:items-center"
                      >
                        <p
                          className="min-w-0 font-medium wrap-anywhere"
                          data-testid={`spa-invitation-email-${entry.id}`}
                        >
                          {entry.email}
                        </p>
                        {entry.role ? (
                          <RolePills
                            role={entry.role}
                            label={(role) => t(ROLE_MESSAGE_KEYS[role])}
                          />
                        ) : (
                          <span className="text-sm text-muted-foreground">
                            {t("team.noRole")}
                          </span>
                        )}
                        <Button
                          type="button"
                          data-testid={`spa-cancel-staff-invitation-${entry.id}`}
                          disabled={cancelling}
                          aria-busy={cancelling || undefined}
                          className={actionClass}
                          onClick={async (event) => {
                            const trigger = event.currentTarget;
                            if (
                              await confirm({
                                title: t("confirmations.cancelInvitation.title"),
                                description: t(
                                  "confirmations.cancelInvitation.description",
                                  { email: entry.email },
                                ),
                                confirmText: t(
                                  "confirmations.cancelInvitation.execute",
                                ),
                                intent: "destructive",
                                returnFocus: trigger,
                              })
                            ) {
                              setPendingInvitationIds((current) =>
                                new Set(current).add(entry.id),
                              );
                              cancel.mutate(entry.id);
                            }
                          }}
                        >
                          {cancelling && (
                            <LoaderCircleIcon
                              aria-hidden
                              className="size-4 shrink-0 motion-safe:animate-spin"
                            />
                          )}
                          {cancelling
                            ? t("confirmations.pending")
                            : t("team.cancel")}
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </UnderlineTabsPanel>
      </UnderlineTabs>
    </div>
  );
}
