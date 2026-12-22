"use client";

import {
  parseOrganizationRoles,
  type OrganizationRole,
} from "@greendex/auth/permissions";
import { useTranslations } from "@greendex/i18n/client";
import { useDateFormat } from "@greendex/i18n/datetime/client";
import { useSuspenseQueries } from "@tanstack/react-query";
import { Button } from "@ui-sdk/react/button";
import { MailQuestionIcon, PlusIcon, UsersRoundIcon } from "lucide-react";

import { ROLE_MESSAGE_KEYS } from "@/features/organizations/components/organization-role-labels";
import { useOrganizationPanel } from "@/features/organizations/components/spa/organization-panel-context";
import { membershipActions } from "@/features/organizations/membership-actions";
import { useOrganizationSwitchBlocked } from "@/features/organizations/organization-switch";
import { canManageStaffInvitations } from "@/features/organizations/staff-invitation-policy";
import {
  staffInvitationsOptions,
  staffMembersOptions,
} from "@/features/organizations/staff-query-options";
import { useHydrated } from "@/hooks/use-hydrated";
import { useApiReasonText } from "@/lib/orpc/use-api-error-text";
import { EmptyState } from "@/ui-sdk/empty-state";
import { StatusPill } from "@/ui-sdk/status-pill";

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
  const t = useTranslations("organizations");
  const dateFormat = useDateFormat();
  const reasonText = useApiReasonText();
  const panel = useOrganizationPanel();
  const switchBlocked = useOrganizationSwitchBlocked();
  const hydrated = useHydrated();
  const openersDisabled = !hydrated || switchBlocked || !panel;
  const canManageInvitations = canManageStaffInvitations(membershipRole);
  const [members, pending] = useSuspenseQueries({
    queries: [
      staffMembersOptions(activeOrganizationId),
      staffInvitationsOptions(activeOrganizationId),
    ],
  });
  const memberActionsDisabled =
    openersDisabled || members.isRefetchError || members.fetchStatus !== "idle";
  const invitationActionsDisabled =
    openersDisabled || pending.isRefetchError || pending.fetchStatus !== "idle";
  const memberRows = members.data.members.filter(
    (entry) => entry.organizationId === activeOrganizationId,
  );
  const invitationRows = pending.data.invitations.filter(
    (entry) => entry.organizationId === activeOrganizationId,
  );
  const mismatched =
    memberRows.length !== members.data.members.length ||
    invitationRows.length !== pending.data.invitations.length;
  return (
    <div className="grid min-w-0 gap-8" data-testid="spa-organization-team">
      {mismatched && (
        <p
          role="alert"
          data-testid="spa-organization-team-mismatch"
          className="text-sm text-destructive"
        >
          {reasonText("ORGANIZATION_CHANGED")}
        </p>
      )}
      <section className="grid gap-3" data-testid="spa-staff-members">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{t("team.membersTitle")}</h2>
          {membershipRole && canManageInvitations && (
            <Button
              type="button"
              data-testid="spa-open-staff-invitation"
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none enabled:hover:bg-primary/90 disabled:opacity-50"
              disabled={invitationActionsDisabled}
              onClick={(event) =>
                panel?.open(
                  {
                    kind: "invite",
                    organizationId: activeOrganizationId,
                    membershipRole,
                  },
                  event.currentTarget,
                )
              }
            >
              <PlusIcon aria-hidden className="size-4" />
              {t("team.inviteTitle")}
            </Button>
          )}
        </div>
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
            {memberRows.map((entry) => (
              <li
                key={entry.id}
                data-testid={`spa-staff-member-${entry.id}`}
                className="grid gap-3 py-4 @lg/work:grid-cols-[minmax(0,1fr)_auto_auto_auto] @lg/work:items-center"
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
                <dl className="text-sm">
                  <dt className="font-medium">{t("team.memberSince")}</dt>
                  <dd className="text-muted-foreground">
                    <time
                      className="whitespace-nowrap tabular-nums"
                      dateTime={entry.createdAt}
                    >
                      {dateFormat.format(entry.createdAt, "date.medium")}
                    </time>
                  </dd>
                </dl>
                {membershipRole &&
                  membershipActions(membershipRole, entry.role).canUpdate && (
                    <Button
                      type="button"
                      data-testid={`spa-manage-member-${entry.id}`}
                      aria-label={t("membership.manageLabel", {
                        email: entry.email,
                      })}
                      disabled={memberActionsDisabled}
                      className={actionClass}
                      onClick={(event) =>
                        panel?.open(
                          {
                            kind: "manage-membership",
                            organizationId: activeOrganizationId,
                            membershipId: entry.id,
                            membershipRole,
                          },
                          event.currentTarget,
                        )
                      }
                    >
                      {t("membership.manage")}
                    </Button>
                  )}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="grid gap-3" data-testid="spa-staff-invitations">
        <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold">
          {t("team.pendingTitle")}
          <StatusPill
            tone="muted"
            compact
            className="tabular-nums"
            data-testid="spa-staff-invitation-count"
            data-count={invitationRows.length}
          >
            {invitationRows.length}
          </StatusPill>
        </h2>
        {invitationRows.length === 0 ? (
          <div data-testid="spa-staff-invitations-empty">
            <EmptyState
              icon={<MailQuestionIcon aria-hidden />}
              title={t("team.noPending")}
            />
          </div>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-card px-4">
            {invitationRows.map((entry) => (
              <li
                key={entry.id}
                data-testid={`spa-staff-invitation-${entry.id}`}
                className="grid gap-3 py-4 @lg/work:grid-cols-[minmax(0,1fr)_auto_auto_auto] @lg/work:items-center"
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
                <dl className="flex flex-wrap gap-3 text-sm">
                  <div>
                    <dt className="font-medium">{t("team.sentDate")}</dt>
                    <dd className="text-muted-foreground">
                      <time
                        className="whitespace-nowrap tabular-nums"
                        dateTime={entry.createdAt}
                      >
                        {dateFormat.format(entry.createdAt, "date.medium")}
                      </time>
                    </dd>
                  </div>
                  <div>
                    <dt className="font-medium">{t("team.expiryDate")}</dt>
                    <dd className="text-muted-foreground">
                      <time
                        className="whitespace-nowrap tabular-nums"
                        dateTime={entry.expiresAt}
                      >
                        {dateFormat.format(entry.expiresAt, "date.medium")}
                      </time>
                    </dd>
                  </div>
                </dl>
                {canManageInvitations && (
                  <Button
                    type="button"
                    data-testid={`spa-manage-staff-invitation-${entry.id}`}
                    disabled={invitationActionsDisabled}
                    className={actionClass}
                    onClick={(event) =>
                      panel?.open(
                        {
                          kind: "manage-invitation",
                          organizationId: activeOrganizationId,
                          invitationId: entry.id,
                        },
                        event.currentTarget,
                      )
                    }
                  >
                    {t("team.manageInvitation")}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
