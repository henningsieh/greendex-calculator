"use client";

import {
  ORGANIZATION_ROLES,
  parseOrganizationRoles,
  type OrganizationRole,
} from "@greendex/auth/permissions";
import { useTranslations } from "@greendex/i18n/client";
import {
  useMutation,
  useQueryClient,
  useSuspenseQueries,
} from "@tanstack/react-query";
import { useRef, useState, type SyntheticEvent } from "react";

import { useConfirmDialog } from "@/components/confirm-dialog";
import { ErrorPresentation } from "@/components/error-presentation/error-presentation";
import { PageActionBar } from "@/components/page-action-bar";
import type { PageActionTrigger } from "@/components/page-action-bar/types";
import { ProtectedPageLayout } from "@/components/protected-page-layout";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { orpc, orpcQuery } from "@/lib/orpc/orpc";

const STAFF_ROLES = [
  ORGANIZATION_ROLES.OrganizationOwner,
  ORGANIZATION_ROLES.OrganizationAdmin,
] as const;
type StaffRole = (typeof STAFF_ROLES)[number];

const membersOptions = {
  ...orpcQuery.organizations.listMembers.queryOptions({
    input: {},
    meta: { costTrackerORPC: true },
  }),
};

const pendingOptions = {
  ...orpcQuery.organizations.listPendingInvitations.queryOptions({
    input: {},
    meta: { costTrackerORPC: true },
  }),
};

// Stored role identifiers never reach the screen; each role maps to a
// gender-neutral label in the `organizations.roles` bundle.
const ROLE_MESSAGE_KEYS = {
  [ORGANIZATION_ROLES.OrganizationOwner]: "roles.owner",
  [ORGANIZATION_ROLES.OrganizationAdmin]: "roles.admin",
  [ORGANIZATION_ROLES.ProjectCoordinator]: "roles.coordinator",
  [ORGANIZATION_ROLES.Participant]: "roles.participant",
} as const satisfies Record<OrganizationRole, string>;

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
  currentUserEmail,
}: {
  currentUserEmail: string;
}) {
  const queryClient = useQueryClient();
  const t = useTranslations("organizations");
  const { confirm, dialog } = useConfirmDialog();
  const [members, pending] = useSuspenseQueries({
    queries: [membersOptions, pendingOptions],
  });
  const [inviteOpen, setInviteOpen] = useState(false);
  const inviteTrigger = useRef<PageActionTrigger>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<StaffRole>(
    ORGANIZATION_ROLES.OrganizationAdmin,
  );
  const [formError, setFormError] = useState<React.ReactNode>("");
  const [cancelError, setCancelError] = useState<React.ReactNode>(null);
  const [pendingInvitationIds, setPendingInvitationIds] = useState(
    () => new Set<string>(),
  );

  const memberRows = members.data.members;
  const invitationRows = pending.data.invitations;
  const ownRole =
    memberRows.find(
      (entry) => entry.email.toLowerCase() === currentUserEmail.toLowerCase(),
    )?.role ?? "";
  const ownIsOwner = parseOrganizationRoles(ownRole).includes(
    ORGANIZATION_ROLES.OrganizationOwner,
  );
  const canInvite =
    ownIsOwner ||
    parseOrganizationRoles(ownRole).includes(
      ORGANIZATION_ROLES.OrganizationAdmin,
    );
  const availableRoles = ownIsOwner
    ? STAFF_ROLES
    : STAFF_ROLES.filter(
        (entry) => entry !== ORGANIZATION_ROLES.OrganizationOwner,
      );

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: membersOptions.queryKey }),
      queryClient.invalidateQueries({ queryKey: pendingOptions.queryKey }),
    ]);
  }

  const invite = useMutation({
    mutationFn: (input: { email: string; role: StaffRole }) =>
      orpc.organizations.inviteMember(input),
    onSuccess: async (result) => {
      setInviteOpen(false);
      setEmail("");
      setRole(ORGANIZATION_ROLES.OrganizationAdmin);
      setFormError("");
      toast.add({
        title: t("team.invitationSent", { email: result.email }),
        type: "success",
      });
      await refresh();
    },
    onError: (error) => {
      setFormError(<ErrorPresentation error={error} />);
    },
  });

  const cancel = useMutation({
    mutationFn: (invitationId: string) =>
      orpc.organizations.cancelInvitation({ invitationId }),
    onSuccess: async () => {
      setCancelError("");
      toast.add({ title: t("team.invitationCancelled"), type: "success" });
      await refresh();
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

  function sendInvite(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (canInvite && !invite.isPending) invite.mutate({ email, role });
  }

  return (
    <ProtectedPageLayout
      header={{
        page: "team",
        description: t("page.teamDescription"),
        actionBar: canInvite ? (
          <PageActionBar
            actions={[
              {
                kind: "command",
                id: "open-staff-invitation",
                label: t("team.inviteTitle"),
                primary: true,
                onSelect: (trigger) => {
                  inviteTrigger.current = trigger;
                  setInviteOpen(true);
                },
              },
            ]}
          />
        ) : undefined,
      }}
    >
      {dialog}
      <Dialog
        open={inviteOpen}
        onOpenChange={(open) => {
          if (!invite.isPending) setInviteOpen(open);
        }}
      >
        <DialogContent
          data-testid="staff-invite"
          finalFocus={() => inviteTrigger.current?.() ?? false}
        >
          <DialogHeader>
            <DialogTitle>{t("team.inviteTitle")}</DialogTitle>
            <DialogDescription>{t("team.inviteDescription")}</DialogDescription>
          </DialogHeader>
          <form className="grid gap-4" onSubmit={sendInvite}>
            <div className="space-y-2">
              <Label htmlFor="staff-invite-email">
                {t("team.columns.email")}
              </Label>
              <Input
                id="staff-invite-email"
                data-testid="staff-invite-email"
                name="email"
                autoComplete="email"
                spellCheck={false}
                required
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="staff-invite-role">{t("team.columns.role")}</Label>
              <Select<StaffRole>
                value={role}
                onValueChange={(value) => {
                  if (value) setRole(value);
                }}
              >
                <SelectTrigger
                  id="staff-invite-role"
                  data-testid="staff-invite-role"
                >
                  <SelectValue>{t(ROLE_MESSAGE_KEYS[role])}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {availableRoles.map((entry) => (
                    <SelectItem
                      data-testid={`staff-invite-role-${entry}`}
                      key={entry}
                      value={entry}
                    >
                      {t(ROLE_MESSAGE_KEYS[entry])}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {formError && (
              <p role="alert" className="text-sm text-destructive">
                {formError}
              </p>
            )}
            <div className="flex justify-end">
              <Button
                data-testid="send-staff-invitation"
                disabled={invite.isPending || !email}
                type="submit"
              >
                {invite.isPending ? t("team.sending") : t("team.sendInvitation")}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      <SectionTabs defaultValue="members">
        <SectionTabsList>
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
              data-count={invitationRows.length}
            >
              {invitationRows.length}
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
                  {memberRows.map((entry) => (
                    <TableRow
                      key={entry.id}
                      data-testid={`staff-member-${entry.id}`}
                    >
                      <TableCell className="wrap-anywhere whitespace-normal">
                        {entry.name}
                      </TableCell>
                      <TableCell className="wrap-anywhere whitespace-normal">
                        {entry.email}
                      </TableCell>
                      <TableCell>
                        <span className="flex flex-wrap gap-1">
                          {roleBadges(entry.role, (entry) =>
                            t(ROLE_MESSAGE_KEYS[entry]),
                          )}
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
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
                  {invitationRows.map((entry) => (
                    <TableRow
                      key={entry.id}
                      data-testid={`staff-invitation-${entry.id}`}
                    >
                      <TableCell className="wrap-anywhere whitespace-normal">
                        {entry.email}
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
                                title: t("confirmations.cancelInvitation.title"),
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
                  ))}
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
    </ProtectedPageLayout>
  );
}
