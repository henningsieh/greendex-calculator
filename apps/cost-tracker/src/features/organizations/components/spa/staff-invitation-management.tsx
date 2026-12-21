"use client";

import { useTranslations } from "@greendex/i18n/client";
import {
  useIsMutating,
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Button } from "@ui-sdk/react/button";
import { LoaderCircleIcon } from "lucide-react";
import { useState } from "react";

import {
  isOrganizationSwitchBlocked,
  useOrganizationSwitchBlocked,
} from "@/features/organizations/organization-switch";
import {
  staffInvitationMutationKey,
  staffInvitationsOptions,
} from "@/features/organizations/staff-query-options";
import { useConfirmation } from "@/features/shell/components/confirmation-provider";
import { useNotifications } from "@/features/shell/components/notifications";
import { orpc } from "@/lib/orpc/orpc";
import { useApiErrorText, useApiReasonText } from "@/lib/orpc/use-api-error-text";

export function StaffInvitationManagement({
  organizationId,
  invitationId,
  isCurrent,
  onComplete,
}: {
  organizationId: string;
  invitationId: string;
  isCurrent: () => boolean;
  onComplete: () => void;
}) {
  const t = useTranslations("organizations");
  const queryClient = useQueryClient();
  const confirm = useConfirmation();
  const notifications = useNotifications();
  const errorText = useApiErrorText();
  const reasonText = useApiReasonText();
  const switchBlocked = useOrganizationSwitchBlocked();
  const [failure, setFailure] = useState("");
  const options = staffInvitationsOptions(organizationId);
  const { data } = useSuspenseQuery(options);
  const invitation = data.invitations.find(isSelectedInvitation);
  const mutationKey = staffInvitationMutationKey(organizationId);
  const cancel = useMutation({
    mutationKey,
    mutationFn: () =>
      orpc.organizations.cancelInvitation({ organizationId, invitationId }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: options.queryKey,
        exact: true,
        refetchType: isOrganizationSwitchBlocked(queryClient) ? "none" : "active",
      });
      if (isCurrent() && !isOrganizationSwitchBlocked(queryClient)) {
        notifications.show(t("team.invitationCancelled"));
        onComplete();
      }
    },
    onError: (error) => {
      if (isCurrent() && !isOrganizationSwitchBlocked(queryClient))
        setFailure(errorText(error));
    },
  });
  const busy = useIsMutating({ mutationKey, exact: true }) > 0;

  function isSelectedInvitation(entry: { id: string; organizationId: string }) {
    return entry.id === invitationId && entry.organizationId === organizationId;
  }

  async function requestCancellation(trigger: HTMLElement, email: string) {
    if (
      (await confirm({
        title: t("confirmations.cancelInvitation.title"),
        description: t("confirmations.cancelInvitation.description", { email }),
        confirmText: t("confirmations.cancelInvitation.execute"),
        intent: "destructive",
        returnFocus: trigger,
      })) &&
      isCurrent() &&
      !isOrganizationSwitchBlocked(queryClient) &&
      !queryClient.isMutating({ mutationKey, exact: true }) &&
      queryClient
        .getQueryData(options.queryKey)
        ?.invitations.some(isSelectedInvitation)
    ) {
      setFailure("");
      cancel.mutate();
    }
  }

  return (
    <section
      data-testid="spa-staff-invitation-management"
      className="grid gap-4 rounded-xl border border-border bg-card p-4"
    >
      <h2 className="text-lg font-semibold">{t("team.manageInvitationTitle")}</h2>
      {invitation ? (
        <>
          <dl className="text-sm">
            <dt className="font-medium">{t("team.columns.email")}</dt>
            <dd
              className="wrap-anywhere text-muted-foreground"
              data-testid={`spa-managed-invitation-email-${invitation.id}`}
            >
              {invitation.email}
            </dd>
          </dl>
          {failure && (
            <p
              role="alert"
              className="text-sm text-destructive"
              data-testid="spa-staff-invitation-cancel-error"
            >
              {failure}
            </p>
          )}
          <Button
            type="button"
            aria-haspopup="dialog"
            data-testid={`spa-cancel-staff-invitation-${invitation.id}`}
            disabled={busy || switchBlocked}
            aria-busy={busy || undefined}
            className="inline-flex min-h-10 w-fit items-center gap-2 rounded-lg bg-destructive px-4 py-2 text-sm font-medium text-destructive-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none enabled:hover:bg-destructive/90 disabled:opacity-50"
            onClick={(event) =>
              void requestCancellation(event.currentTarget, invitation.email)
            }
          >
            {busy && (
              <LoaderCircleIcon
                aria-hidden
                className="size-4 shrink-0 motion-safe:animate-spin"
              />
            )}
            {t(
              busy
                ? "confirmations.pending"
                : "confirmations.cancelInvitation.execute",
            )}
          </Button>
        </>
      ) : (
        !busy && (
          <p role="alert" className="text-sm text-destructive">
            {reasonText("STAFF_INVITATION_NOT_FOUND")}
          </p>
        )
      )}
    </section>
  );
}
