"use client";

import { ORGANIZATION_ROLES } from "@greendex/auth/permissions";
import { useTranslations } from "@greendex/i18n/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type SyntheticEvent } from "react";

import {
  ErrorPresentation,
  ErrorReason,
} from "@/components/error-presentation/error-presentation";
import { PageActionBar } from "@/components/page-action-bar";
import type { PageActionTrigger } from "@/components/page-action-bar/types";
import { Button } from "@/components/ui/button";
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
import { toast } from "@/components/ui/toast";
import { ROLE_MESSAGE_KEYS } from "@/features/organizations/components/organization-role-labels";
import { staffInvitationGrantRoles } from "@/features/organizations/staff-invitation-policy";
import { staffInvitationsOptions } from "@/features/organizations/staff-query-options";
import type { StaffRole } from "@/features/organizations/types";
import { orpcQuery } from "@/lib/orpc/orpc";

export function StaffInviteAction({
  activeOrganizationId,
  membershipRole,
}: {
  activeOrganizationId: string;
  membershipRole: string | undefined;
}) {
  const queryClient = useQueryClient();
  const t = useTranslations("organizations");
  const [inviteOpen, setInviteOpen] = useState(false);
  const inviteTrigger = useRef<PageActionTrigger>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<StaffRole>(
    ORGANIZATION_ROLES.OrganizationAdmin,
  );
  const [formError, setFormError] = useState<React.ReactNode>(null);
  const availableRoles = staffInvitationGrantRoles(membershipRole);

  const invite = useMutation(
    orpcQuery.organizations.inviteMember.mutationOptions({
      onSuccess: async (result) => {
        if (result.organizationId !== activeOrganizationId) {
          setFormError(<ErrorReason reason="ORGANIZATION_CHANGED" />);
          return;
        }
        setInviteOpen(false);
        setEmail("");
        setRole(ORGANIZATION_ROLES.OrganizationAdmin);
        setFormError("");
        toast.add({
          title: t("team.invitationSent", { email: result.email }),
          type: "success",
        });
        const invitationsOptions = staffInvitationsOptions(activeOrganizationId);
        const { queryKey } = invitationsOptions;
        if (queryClient.getQueryState(queryKey)?.status === "success") {
          await queryClient.invalidateQueries({ queryKey, refetchType: "all" });
        } else {
          // The header can send an invite before the body hydrates its list.
          await queryClient.cancelQueries({ queryKey });
          await queryClient
            .query({ ...invitationsOptions, staleTime: 0 })
            .catch(() => undefined);
        }
      },
      onError: (error) => {
        setFormError(<ErrorPresentation error={error} />);
      },
    }),
  );

  if (availableRoles.length === 0) return null;

  function sendInvite(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (availableRoles.includes(role) && !invite.isPending)
      invite.mutate({ organizationId: activeOrganizationId, email, role });
  }

  return (
    <>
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
    </>
  );
}
