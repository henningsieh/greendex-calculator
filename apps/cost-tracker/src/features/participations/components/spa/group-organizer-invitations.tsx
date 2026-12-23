"use client";

import { useLocale, useTranslations } from "@greendex/i18n/client";
import { useDateFormat } from "@greendex/i18n/datetime/client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useState } from "react";

import { groupOrganizerInvitationTransition } from "@/features/partnerships/group-organizer-invitation-lifecycle";
import { GROUP_ORGANIZER_INVITATION_EMAIL_MAX_LENGTH } from "@/features/partnerships/validation-schemas";
import type { NotificationResult } from "@/features/shell/components/notifications";
import { isSupportedLocale } from "@/lib/i18n/locales";
import { ErrorPresentation } from "@/lib/orpc/error-presentation";
import { orpc, orpcQuery } from "@/lib/orpc/orpc";
import { ListButton } from "@/ui-sdk/list-controls";

import { GroupOrganizerInvitationsSkeleton } from "./group-organizer-invitations-skeleton";
import { field, LoadError } from "./panel-controls";
import { workspacePolicy } from "./workspace-data";

export function GroupOrganizerInvitations({
  partnershipId,
  editable,
  notify,
}: {
  partnershipId: string;
  editable: boolean;
  notify: (result: NotificationResult) => void;
}) {
  const t = useTranslations("participations");
  const dateFormat = useDateFormat();
  const locale = useLocale();
  const [email, setEmail] = useState("");
  const query = useQuery(
    orpcQuery.groupOrganizerInvitations.list.queryOptions({
      input: { partnershipId },
      ...workspacePolicy,
    }),
  );

  const action = useMutation({
    mutationFn: (command: () => Promise<NotificationResult>) => command(),
    onSuccess: (result) => notify(result),
    onError: (error) =>
      notify({
        type: "error",
        title: t("groupOrganizer.invitation.actionFailed"),
        description: <ErrorPresentation error={error} />,
      }),
    onSettled: async () => {
      await query.refetch();
    },
  });

  function deliveryFeedback(delivery: "sent" | "failed"): NotificationResult {
    return delivery === "sent"
      ? t("groupOrganizer.invitation.sent")
      : { type: "error", title: t("groupOrganizer.invitation.deliveryFailed") };
  }

  function issue() {
    if (!isSupportedLocale(locale)) return;
    const submittedEmail = email;
    action.mutate(async () => {
      const result = await orpc.groupOrganizerInvitations.issue({
        partnershipId,
        email: submittedEmail,
        locale,
      });
      setEmail((draft) => (draft === submittedEmail ? "" : draft));
      return deliveryFeedback(result.delivery);
    });
  }

  return (
    <section
      className="space-y-3 border-t border-border pt-3"
      aria-label={t("groupOrganizer.invitation.title")}
    >
      <h3 className="font-medium">{t("groupOrganizer.invitation.title")}</h3>
      {editable && (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!action.isPending) issue();
          }}
        >
          <Field className="flex-1 space-y-1">
            <FieldLabel>{t("groupOrganizer.invitation.email")}</FieldLabel>
            <Input
              className={field}
              data-testid="group-organizer-invite-email"
              name="email"
              type="email"
              required
              maxLength={GROUP_ORGANIZER_INVITATION_EMAIL_MAX_LENGTH}
              value={email}
              onChange={(event) => setEmail(event.currentTarget.value)}
            />
          </Field>
          <ListButton
            type="submit"
            className="border-border"
            data-testid="issue-group-organizer-invitation"
            disabled={action.isPending}
          >
            {t("groupOrganizer.invitation.issue")}
          </ListButton>
        </form>
      )}
      {query.isPending && <GroupOrganizerInvitationsSkeleton />}
      {query.isLoadingError && <LoadError query={query} />}
      {query.data?.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {t("groupOrganizer.invitation.empty")}
        </p>
      )}
      {query.data && query.data.length > 0 && (
        <ul className="divide-y divide-border">
          {query.data.map(({ id, email: recipient, status, expiresAt }) => (
            <li
              className="flex flex-wrap items-center gap-2 py-2"
              key={id}
              data-testid="group-organizer-invitation"
              data-invitation-id={id}
              data-status={status}
            >
              <div className="min-w-0 flex-1 wrap-anywhere">
                <p>{recipient}</p>
                <p className="text-xs text-muted-foreground">
                  {t(`groupOrganizer.invitation.status.${status}`)}
                  {status === "pending" &&
                    ` · ${t("groupOrganizer.invitation.expires", { date: dateFormat.format(expiresAt, "dateTime.medium") })}`}
                </p>
              </div>
              {editable &&
                isSupportedLocale(locale) &&
                groupOrganizerInvitationTransition(status, "resend") && (
                  <ListButton
                    className="border-border"
                    data-testid="resend-group-organizer-invitation"
                    disabled={action.isPending}
                    onClick={() =>
                      action.mutate(async () => {
                        const result =
                          await orpc.groupOrganizerInvitations.resend({
                            invitationId: id,
                            locale,
                          });
                        return deliveryFeedback(result.delivery);
                      })
                    }
                  >
                    {t("groupOrganizer.invitation.resend")}
                  </ListButton>
                )}
              {editable &&
                groupOrganizerInvitationTransition(status, "cancel") && (
                  <ListButton
                    className="border-border"
                    data-testid="cancel-group-organizer-invitation"
                    disabled={action.isPending}
                    onClick={() =>
                      action.mutate(async () => {
                        await orpc.groupOrganizerInvitations.cancel({
                          invitationId: id,
                        });
                        return t("groupOrganizer.invitation.cancelled");
                      })
                    }
                  >
                    {t("groupOrganizer.invitation.cancel")}
                  </ListButton>
                )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
