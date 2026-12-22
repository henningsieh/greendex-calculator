"use client";

import { ORGANIZATION_ROLES } from "@greendex/auth/permissions";
import { useTranslations } from "@greendex/i18n/client";
import {
  useIsMutating,
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { ChevronDownIcon, LoaderCircleIcon } from "lucide-react";
import { useState, type SyntheticEvent } from "react";

import { ROLE_MESSAGE_KEYS } from "@/features/organizations/components/organization-role-labels";
import { useOrganizationWriteFeedback } from "@/features/organizations/components/spa/use-organization-write-feedback";
import {
  useOrganizationSwitchBlocked,
  waitForOrganizationSwitch,
} from "@/features/organizations/organization-switch";
import {
  organizationFactsAreCurrent,
  refreshOrganizationFacts,
} from "@/features/organizations/refresh-organization-facts";
import { staffInvitationGrantRoles } from "@/features/organizations/staff-invitation-policy";
import {
  staffInvitationMutationKey,
  staffInvitationsOptions,
} from "@/features/organizations/staff-query-options";
import type { StaffRole } from "@/features/organizations/types";
import { useNotifications } from "@/features/shell/components/notifications";
import { orpcQuery } from "@/lib/orpc/orpc";
import { useApiReasonText } from "@/lib/orpc/use-api-error-text";

import motion from "@/ui-sdk/motion.module.css";

const inputClass =
  "min-h-10 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60";
const actionClass =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50";
const selectItemClass =
  "rounded-md px-2.5 py-2 text-sm text-popover-foreground select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground data-selected:font-semibold";

export function StaffInvitationForm({
  organizationId,
  membershipRole,
  isCurrent,
  onComplete,
}: {
  organizationId: string;
  membershipRole: string;
  isCurrent: () => boolean;
  onComplete: () => void;
}) {
  const queryClient = useQueryClient();
  const t = useTranslations("organizations");
  const notifications = useNotifications();
  const feedback = useOrganizationWriteFeedback(isCurrent);
  const reasonText = useApiReasonText();
  const switchBlocked = useOrganizationSwitchBlocked();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<StaffRole>(
    ORGANIZATION_ROLES.OrganizationAdmin,
  );
  const availableRoles = staffInvitationGrantRoles(membershipRole);
  const roleOptions = availableRoles.map((value) => ({
    value,
    label: t(ROLE_MESSAGE_KEYS[value]),
  }));
  const options = staffInvitationsOptions(organizationId);
  const { isSuccess, fetchStatus } = useSuspenseQuery(options);
  const mutationKey = staffInvitationMutationKey(organizationId);
  const invite = useMutation(
    orpcQuery.organizations.inviteMember.mutationOptions({
      mutationKey,
      onSuccess: async (result, submitted) => {
        if (result.organizationId === undefined) {
          if (
            (await waitForOrganizationSwitch(queryClient)) &&
            feedback.canPresentResult()
          ) {
            clearSubmittedEmail(submitted.email);
            feedback.recoverUnverifiedResult();
          }
          return;
        }
        if (result.organizationId !== organizationId) {
          await feedback.showError(reasonText("ORGANIZATION_CHANGED"));
          return;
        }
        const refreshed = await refreshOrganizationFacts(
          queryClient,
          options.queryKey,
          () => {
            if (feedback.canPresentResult()) {
              clearSubmittedEmail(submitted.email);
              notifications.show(
                t("team.invitationSent", { email: result.email }),
              );
            }
          },
        );
        if (refreshed && feedback.canPresentResult()) onComplete();
      },
      onError: feedback.onError,
    }),
  );
  const busy = useIsMutating({ mutationKey, exact: true }) > 0;
  const disabled =
    switchBlocked ||
    feedback.recovering ||
    busy ||
    !isSuccess ||
    fetchStatus !== "idle";

  function clearSubmittedEmail(submittedEmail: string) {
    setEmail((draft) => (draft.trim() === submittedEmail ? "" : draft));
  }

  function sendInvite(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedEmail = email.trim();
    if (
      normalizedEmail &&
      availableRoles.includes(role) &&
      !feedback.recovering &&
      feedback.canPresentResult() &&
      organizationFactsAreCurrent(queryClient, options.queryKey) &&
      !queryClient.isMutating({ mutationKey, exact: true })
    ) {
      invite.mutate({ organizationId, email: normalizedEmail, role });
    }
  }

  if (availableRoles.length === 0) return null;

  return (
    <section
      data-testid="spa-staff-invite"
      className="grid gap-4 rounded-xl border border-border bg-card p-4"
    >
      <div className="grid gap-1.5">
        <h2 className="text-lg font-semibold">{t("team.inviteTitle")}</h2>
        <p className="text-sm text-muted-foreground">
          {t("team.inviteDescription")}
        </p>
      </div>
      <form className="grid gap-4" onSubmit={sendInvite}>
        <Field name="email" className="grid gap-1.5">
          <FieldLabel className="text-sm font-medium">
            {t("team.columns.email")}
          </FieldLabel>
          <Input
            type="email"
            name="email"
            required
            autoComplete="email"
            spellCheck={false}
            data-testid="spa-staff-invite-email"
            className={inputClass}
            disabled={disabled}
            value={email}
            onValueChange={setEmail}
          />
        </Field>
        <Field name="role" className="grid gap-1.5">
          <FieldLabel className="text-sm font-medium">
            {t("team.columns.role")}
          </FieldLabel>
          <Select<StaffRole>
            items={roleOptions}
            value={role}
            disabled={disabled}
            onValueChange={(value) => {
              if (value) setRole(value);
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
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="submit"
            data-testid="spa-send-staff-invitation"
            disabled={disabled || !email.trim()}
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
    </section>
  );
}
