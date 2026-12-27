import { useTranslations } from "@greendex/i18n/client";
import { useQueryClient } from "@tanstack/react-query";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useRef, useState } from "react";

import { setupLinkPath, shareableEntryUrl } from "@/app/paths";
import { env } from "@/env";
import {
  ConfirmRemovalButton,
  field,
  primary,
  ShareLink,
} from "@/features/participations/components/spa/panel-controls";
import { orpc, orpcQuery } from "@/lib/orpc/orpc";
import { ListButton } from "@/ui-sdk/list-controls";

import { usePartnershipAction } from "./use-partnership-action";

export type PartnershipAction = ReturnType<typeof usePartnershipAction>;

export function useAssignPartner(action: PartnershipAction) {
  const t = useTranslations("partnerships");
  return {
    isPending: action.isPending,
    assign: (input: { projectId: string; organizationId: string }) =>
      action.run({
        request: () => orpc.projectPartnerships.assign(input),
        success: t("actionsWorkspace.assigned"),
      }),
  };
}

export function RemovePartnerButton({
  action,
  id,
  organization,
  project,
  testId,
  onRemoved,
  workspace = false,
}: {
  action: PartnershipAction;
  id: string;
  organization: string;
  project: string;
  testId: string;
  onRemoved?: () => void;
  workspace?: boolean;
}) {
  const t = useTranslations("partnerships");
  return (
    <ConfirmRemovalButton
      testId={testId}
      pending={action.isPending}
      label={t("manager.remove")}
      title={t(
        workspace
          ? "actionsWorkspace.removeTitle"
          : "confirmations.removePartnership.title",
      )}
      confirmText={t(
        workspace ? "manager.remove" : "confirmations.removePartnership.execute",
      )}
      description={t("confirmations.removePartnership.description", {
        organization,
        project,
      })}
      onConfirm={() =>
        void action.run({
          request: () => orpc.projectPartnerships.remove({ id }),
          success: t(workspace ? "actionsWorkspace.removed" : "manager.removed"),
          onSuccess: onRemoved,
        })
      }
    />
  );
}

export function useCreatePartnerInvitation() {
  const t = useTranslations("partnerships");
  const action = usePartnershipAction();
  const [fresh, setFresh] = useState<{ id: string; url: string }>();
  const generation = useRef(0);
  return {
    isPending: action.isPending,
    fresh,
    reset: () => {
      generation.current += 1;
      setFresh(undefined);
    },
    clear: (id: string) =>
      setFresh((current) => (current?.id === id ? undefined : current)),
    create: (
      input: { projectId: string; recipientEmail: string },
      onCreated: () => void,
    ) => {
      const current = generation.current;
      setFresh(undefined);
      return action.run({
        isRelevant: () => current === generation.current,
        request: () => orpc.projectPartnerships.createSetupLink(input),
        success: t("setup.linkCreated"),
        onSuccess: ({ id, secret }) => {
          setFresh({
            id,
            url: shareableEntryUrl(
              setupLinkPath(id),
              secret,
              env.NEXT_PUBLIC_BASE_URL,
            ),
          });
          onCreated();
        },
      });
    },
  };
}

export function InvitePartnerForm({
  invitation,
  projectId,
  workspace = false,
}: {
  invitation: ReturnType<typeof useCreatePartnerInvitation>;
  projectId: string | null;
  workspace?: boolean;
}) {
  const t = useTranslations("partnerships");
  const [email, setEmail] = useState("");
  return (
    <form
      className="flex flex-col items-start gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!projectId || !email.trim() || invitation.isPending) return;
        void invitation.create({ projectId, recipientEmail: email.trim() }, () =>
          setEmail(""),
        );
      }}
    >
      <Field className="w-full">
        <FieldLabel>{t("setup.recipientEmail")}</FieldLabel>
        <Input
          type="email"
          required
          autoComplete="email"
          disabled={invitation.isPending}
          data-testid={workspace ? "invite-email" : undefined}
          className={field}
          value={email}
          onValueChange={setEmail}
        />
      </Field>
      <ListButton
        type="submit"
        className={primary}
        data-testid={workspace ? "invite-submit" : undefined}
        disabled={!projectId || !email.trim() || invitation.isPending}
        aria-busy={invitation.isPending}
      >
        {t(invitation.isPending ? "setup.creatingLink" : "setup.createLink")}
      </ListButton>
      {projectId && invitation.fresh && (
        <div
          key={invitation.fresh.id}
          className="w-full min-w-0"
          data-testid={workspace ? "fresh-invitation" : undefined}
          data-agent-hidden
        >
          <ShareLink
            label={t("setup.recipientLink")}
            url={invitation.fresh.url}
          />
        </div>
      )}
    </form>
  );
}

export function CloseInvitationButton({
  action,
  id,
  testId,
  onClosed,
}: {
  action: PartnershipAction;
  id: string;
  testId?: string;
  onClosed?: () => void;
}) {
  const t = useTranslations("partnerships");
  const client = useQueryClient();
  return (
    <ListButton
      disabled={action.isPending}
      aria-busy={action.isPending}
      data-testid={testId}
      data-agent-confirm={t("setup.closeLink")}
      onClick={() =>
        void action.run({
          request: () => orpc.projectPartnerships.disableSetupLink({ id }),
          success: t("setup.linkClosed"),
          onSuccess: () => {
            client.setQueryData(
              orpcQuery.projectPartnerships.listSetupLinks.queryKey(),
              (previous) =>
                previous?.map((link) =>
                  link.id === id ? { ...link, enabled: false } : link,
                ),
            );
            onClosed?.();
          },
        })
      }
    >
      {t(action.isPending ? "setup.closing" : "setup.closeLink")}
    </ListButton>
  );
}
