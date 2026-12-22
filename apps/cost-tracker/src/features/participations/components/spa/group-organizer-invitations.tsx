"use client";

import { useFormatter, useTranslations } from "@greendex/i18n/client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useState } from "react";

import type { NotificationResult } from "@/features/shell/components/notifications";
import { orpc, orpcQuery } from "@/lib/orpc/orpc";
import { useApiErrorText } from "@/lib/orpc/use-api-error-text";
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
  const format = useFormatter();
  const errorText = useApiErrorText();
  const [email, setEmail] = useState("");
  const query = useQuery(
    orpcQuery.groupOrganizerInvitations.list.queryOptions({
      input: { partnershipId },
      ...workspacePolicy,
    }),
  );

  const action = useMutation({
    mutationFn: (command: () => Promise<NotificationResult>) => command(),
    onSuccess: notify,
    onError: (error) => notify({ type: "error", title: errorText(error) }),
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
    action.mutate(async () => {
      const result = await orpc.groupOrganizerInvitations.issue({
        partnershipId,
        email,
      });
      setEmail("");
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
              maxLength={254}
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
      {query.isError && <LoadError query={query} />}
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
                    ` · ${t("groupOrganizer.invitation.expires", { date: format.dateTime(expiresAt, { dateStyle: "medium", timeStyle: "short" }) })}`}
                </p>
              </div>
              {editable && status === "pending" && (
                <>
                  <ListButton
                    className="border-border"
                    data-testid="resend-group-organizer-invitation"
                    disabled={action.isPending}
                    onClick={() =>
                      action.mutate(async () => {
                        const result =
                          await orpc.groupOrganizerInvitations.resend({
                            invitationId: id,
                          });
                        return deliveryFeedback(result.delivery);
                      })
                    }
                  >
                    {t("groupOrganizer.invitation.resend")}
                  </ListButton>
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
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
