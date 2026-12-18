"use client";

import { ORGANIZATION_ROLES } from "@greendex/auth/permissions";
import { useTranslations } from "@greendex/i18n/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@ui-sdk/react/button";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/react/dialog";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { ChevronDownIcon, LoaderCircleIcon, PlusIcon, XIcon } from "lucide-react";
import { useRef, useState, type SyntheticEvent } from "react";

import { ROLE_MESSAGE_KEYS } from "@/features/organizations/components/organization-role-labels";
import { staffInvitationGrantRoles } from "@/features/organizations/staff-invitation-policy";
import { staffInvitationsOptions } from "@/features/organizations/staff-query-options";
import type { StaffRole } from "@/features/organizations/types";
import { useNotifications } from "@/features/shell/components/notifications";
import { orpcQuery } from "@/lib/orpc/orpc";
import { useApiErrorText, useApiReasonText } from "@/lib/orpc/use-api-error-text";

import motion from "@/ui-sdk/motion.module.css";

const inputClass =
  "min-h-10 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60";
const actionClass =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50";
const selectItemClass =
  "rounded-md px-2.5 py-2 text-sm text-popover-foreground select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground data-selected:font-semibold";

export function StaffInviteAction({
  activeOrganizationId,
  membershipRole,
}: {
  activeOrganizationId: string;
  membershipRole: string | undefined;
}) {
  const queryClient = useQueryClient();
  const t = useTranslations("organizations");
  const notifications = useNotifications();
  const errorText = useApiErrorText();
  const reasonText = useApiReasonText();
  const emailInput = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<StaffRole>(
    ORGANIZATION_ROLES.OrganizationAdmin,
  );
  const [formError, setFormError] = useState("");
  const availableRoles = staffInvitationGrantRoles(membershipRole);
  const roleOptions = availableRoles.map((value) => ({
    value,
    label: t(ROLE_MESSAGE_KEYS[value]),
  }));
  const invite = useMutation(
    orpcQuery.organizations.inviteMember.mutationOptions({
      onSuccess: async (result) => {
        if (result.organizationId !== activeOrganizationId) {
          setFormError(reasonText("ORGANIZATION_CHANGED"));
          return;
        }
        setOpen(false);
        setEmail("");
        setRole(ORGANIZATION_ROLES.OrganizationAdmin);
        setFormError("");
        notifications.show(t("team.invitationSent", { email: result.email }));
        await queryClient.invalidateQueries({
          queryKey: staffInvitationsOptions(activeOrganizationId).queryKey,
          refetchType: "all",
        });
      },
      onError: (error) => {
        setFormError(errorText(error));
      },
    }),
  );

  if (availableRoles.length === 0) return null;

  function sendInvite(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedEmail = email.trim();
    if (normalizedEmail && availableRoles.includes(role) && !invite.isPending) {
      setFormError("");
      invite.mutate({
        organizationId: activeOrganizationId,
        email: normalizedEmail,
        role,
      });
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (invite.isPending) return;
        if (!next) setFormError("");
        setOpen(next);
      }}
    >
      <DialogTrigger
        data-testid="spa-open-staff-invitation"
        className={`${actionClass} bg-primary text-primary-foreground enabled:hover:bg-primary/90`}
      >
        <PlusIcon aria-hidden className="size-4" />
        {t("team.inviteTitle")}
      </DialogTrigger>
      <DialogBackdrop className="fixed inset-0 bg-black/45" />
      <DialogContent
        initialFocus={() => emailInput.current}
        data-testid="spa-staff-invite"
        className="fixed inset-x-0 top-0 bottom-(--keyboard-inset,0px) m-auto grid h-fit max-h-[calc(100dvh-var(--keyboard-inset,0px)-2rem)] w-[calc(100%-2rem)] max-w-md gap-4 overflow-y-auto rounded-2xl border border-border bg-popover p-4 text-popover-foreground shadow-xl sm:p-6"
      >
        <DialogClose
          aria-label={t("confirmations.close")}
          data-testid="spa-staff-invite-close"
          disabled={invite.isPending}
          className="absolute inset-e-3 top-3 inline-grid size-9 place-items-center rounded-lg border-transparent bg-transparent text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
        >
          <XIcon aria-hidden className="size-4" />
        </DialogClose>
        <div className="grid gap-1.5">
          <DialogTitle className="pe-10 text-lg font-semibold">
            {t("team.inviteTitle")}
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            {t("team.inviteDescription")}
          </DialogDescription>
        </div>
        <form className="grid gap-4" onSubmit={sendInvite}>
          <Field name="email" className="grid gap-1.5">
            <FieldLabel className="text-sm font-medium">
              {t("team.columns.email")}
            </FieldLabel>
            <Input
              ref={emailInput}
              type="email"
              name="email"
              required
              autoComplete="email"
              spellCheck={false}
              data-testid="spa-staff-invite-email"
              className={inputClass}
              disabled={invite.isPending}
              value={email}
              onValueChange={(value) => {
                setEmail(value);
                setFormError("");
              }}
            />
          </Field>
          <Field name="role" className="grid gap-1.5">
            <FieldLabel className="text-sm font-medium">
              {t("team.columns.role")}
            </FieldLabel>
            <Select<StaffRole>
              items={roleOptions}
              value={role}
              disabled={invite.isPending}
              onValueChange={(value) => {
                if (value) setRole(value);
                setFormError("");
              }}
            >
              <SelectTrigger
                data-testid="spa-staff-invite-role"
                className={`${inputClass} flex items-center justify-between gap-2`}
              >
                <SelectValue />
                <ChevronDownIcon
                  aria-hidden
                  className="size-4 shrink-0 text-muted-foreground"
                />
              </SelectTrigger>
              <SelectContent
                className={`${motion.popup} z-50 min-w-(--anchor-width) overflow-hidden rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg`}
              >
                {roleOptions.map((option) => (
                  <SelectItem
                    key={option.value}
                    value={option.value}
                    data-testid={`spa-staff-invite-role-${option.value}`}
                    className={selectItemClass}
                  >
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {formError && (
            <p
              role="alert"
              className="text-sm text-destructive"
              data-testid="spa-staff-invite-error"
            >
              {formError}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <DialogClose
              disabled={invite.isPending}
              className={`${actionClass} border border-border enabled:hover:bg-accent`}
            >
              {t("confirmations.cancel")}
            </DialogClose>
            <Button
              type="submit"
              data-testid="spa-send-staff-invitation"
              disabled={invite.isPending || !email.trim()}
              className={`${actionClass} bg-primary text-primary-foreground enabled:hover:bg-primary/90`}
            >
              {invite.isPending && (
                <LoaderCircleIcon
                  aria-hidden
                  className="size-4 shrink-0 motion-safe:animate-spin"
                />
              )}
              {t(invite.isPending ? "team.sending" : "team.sendInvitation")}
            </Button>
          </div>
          <span className="sr-only" aria-live="polite">
            {invite.isPending ? t("team.sending") : ""}
          </span>
        </form>
      </DialogContent>
    </Dialog>
  );
}
