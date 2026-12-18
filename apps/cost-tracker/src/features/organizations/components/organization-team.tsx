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
import { useState, useSyncExternalStore } from "react";

import { useConfirmDialog } from "@/components/confirm-dialog";
import {
  ErrorPresentation,
  ErrorReason,
} from "@/components/error-presentation/error-presentation";
import {
  SectionTabs,
  SectionTabsContent,
  SectionTabsList,
  SectionTabsTrigger,
} from "@/components/section-tabs";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { ROLE_MESSAGE_KEYS } from "@/features/organizations/components/organization-role-labels";
import {
  staffInvitationsOptions,
  staffMembersOptions,
} from "@/features/organizations/staff-query-options";
import { orpc } from "@/lib/orpc/orpc";

function roleBadges(role: string, label: (entry: OrganizationRole) => string) {
  return parseOrganizationRoles(role).map((entry) => (
    <Badge
      key={entry}
      variant="secondary"
      data-testid={`staff-role-${entry}`}
      data-role={entry}
    >
      {label(entry)}
    </Badge>
  ));
}

export function OrganizationTeam({
  activeOrganizationId,
}: {
  activeOrganizationId: string;
}) {
  const queryClient = useQueryClient();
  const t = useTranslations("organizations");
  const isHydrated = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );
  const { confirm, dialog } = useConfirmDialog();
  const [members, pending] = useSuspenseQueries({
    queries: [
      staffMembersOptions(activeOrganizationId),
      staffInvitationsOptions(activeOrganizationId),
    ],
  });
  const [cancelError, setCancelError] = useState<React.ReactNode>(null);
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
      setCancelError("");
      toast.add({ title: t("team.invitationCancelled"), type: "success" });
      await queryClient.invalidateQueries({
        queryKey: staffInvitationsOptions(activeOrganizationId).queryKey,
      });
    },
    onError: (error) => {
      setCancelError(<ErrorPresentation error={error} />);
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
    <>
      {dialog}
      {mismatched && (
        <p
          role="alert"
          data-testid="organization-team-mismatch"
          className="text-sm text-destructive"
        >
          <ErrorReason reason="ORGANIZATION_CHANGED" />
        </p>
      )}
      <SectionTabs defaultValue="members">
        <SectionTabsList inert={!isHydrated}>
          <SectionTabsTrigger value="members" data-testid="staff-tab-members">
            {t("team.membersTitle")}
          </SectionTabsTrigger>
          <SectionTabsTrigger
            value="invitations"
            data-testid="staff-tab-invitations"
          >
            {t("team.pendingTitle")}
            <Badge
              variant="secondary"
              data-testid="staff-invitation-count"
              data-count={verifiedInvitationRows.length}
            >
              {verifiedInvitationRows.length}
            </Badge>
          </SectionTabsTrigger>
        </SectionTabsList>
        <SectionTabsContent value="members">
          <Card data-testid="staff-members">
            <CardHeader>
              <CardTitle>{t("team.membersTitle")}</CardTitle>
              <CardDescription>{t("team.membersDescription")}</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("team.columns.name")}</TableHead>
                    <TableHead>{t("team.columns.email")}</TableHead>
                    <TableHead>{t("team.columns.roles")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {memberRows.map((entry, index) => {
                    if (entry.organizationId !== activeOrganizationId) {
                      return (
                        <TableRow
                          key={entry.id}
                          data-testid={`staff-member-unverified-${index}`}
                        >
                          <TableCell colSpan={3}>
                            {t("team.unverifiedRow")}
                          </TableCell>
                        </TableRow>
                      );
                    }
                    return (
                      <TableRow
                        key={entry.id}
                        data-testid={`staff-member-${entry.id}`}
                      >
                        <TableCell>
                          <span data-testid={`member-name-${entry.id}`}>
                            {entry.name}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span data-testid={`member-email-${entry.id}`}>
                            {entry.email}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className="flex flex-wrap gap-1">
                            {roleBadges(entry.role, (entry) =>
                              t(ROLE_MESSAGE_KEYS[entry]),
                            )}
                          </span>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {memberRows.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={3}>{t("team.noMembers")}</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </SectionTabsContent>
        <SectionTabsContent value="invitations">
          {cancelError && (
            <Alert variant="destructive">
              <AlertTitle>{t("team.unavailable")}</AlertTitle>
              <AlertDescription>{cancelError}</AlertDescription>
            </Alert>
          )}
          <Card>
            <CardHeader>
              <CardTitle>{t("team.pendingTitle")}</CardTitle>
              <CardDescription>{t("team.pendingDescription")}</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("team.columns.email")}</TableHead>
                    <TableHead>{t("team.columns.role")}</TableHead>
                    <TableHead>
                      <span className="sr-only">{t("team.columns.actions")}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invitationRows.map((entry, index) => {
                    if (entry.organizationId !== activeOrganizationId) {
                      return (
                        <TableRow
                          key={entry.id}
                          data-testid={`staff-invitation-unverified-${index}`}
                        >
                          <TableCell colSpan={3}>
                            {t("team.unverifiedRow")}
                          </TableCell>
                        </TableRow>
                      );
                    }
                    return (
                      <TableRow
                        key={entry.id}
                        data-testid={`staff-invitation-${entry.id}`}
                      >
                        <TableCell className="wrap-anywhere whitespace-normal">
                          <span data-testid={`invitation-email-${entry.id}`}>
                            {entry.email}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className="flex flex-wrap gap-1">
                            {entry.role
                              ? roleBadges(entry.role, (role) =>
                                  t(ROLE_MESSAGE_KEYS[role]),
                                )
                              : t("team.noRole")}
                          </span>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            data-testid={`cancel-staff-invitation-${entry.id}`}
                            disabled={pendingInvitationIds.has(entry.id)}
                            onClick={async () => {
                              if (
                                await confirm({
                                  title: t(
                                    "confirmations.cancelInvitation.title",
                                  ),
                                  description: t(
                                    "confirmations.cancelInvitation.description",
                                    {
                                      email: entry.email,
                                    },
                                  ),
                                  confirmText: t(
                                    "confirmations.cancelInvitation.execute",
                                  ),
                                  isDestructive: true,
                                })
                              ) {
                                setPendingInvitationIds((current) =>
                                  new Set(current).add(entry.id),
                                );
                                cancel.mutate(entry.id);
                              }
                            }}
                            type="button"
                            variant="outline"
                          >
                            {pendingInvitationIds.has(entry.id)
                              ? t("confirmations.pending")
                              : t("team.cancel")}
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {invitationRows.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={3}>{t("team.noPending")}</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </SectionTabsContent>
      </SectionTabs>
    </>
  );
}
