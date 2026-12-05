"use client";

import { useTranslations } from "@greendex/i18n/client";
import { LinkIcon, MailPlusIcon } from "lucide-react";
import { use } from "react";

import {
  PageActionBar,
  PageActionBarSkeleton,
} from "@/components/page-action-bar";
import type { PageActionTrigger } from "@/components/page-action-bar/types";
import { useReadyOrganizationContext } from "@/features/organizations/organization-switch";
import {
  ParticipantCoordinationRetry,
  useParticipantCoordination,
} from "@/features/participations/components/participant-coordination-frame";
import { authClient } from "@/lib/auth-client";

export function ParticipantCoordinationActionSkeleton({
  measureOnly,
}: { measureOnly?: boolean } = {}) {
  const t = useTranslations("participations");
  return (
    <PageActionBarSkeleton
      measureOnly={measureOnly}
      actions={[
        {
          id: "add-registered-person",
          label: t("surface.addRegistered"),
          icon: <LinkIcon aria-hidden="true" />,
          primary: true,
        },
        {
          id: "invite-person-email",
          label: t("surface.inviteEmail"),
          icon: <MailPlusIcon aria-hidden="true" />,
          variant: "outline",
        },
      ]}
    />
  );
}

type CoordinatingOrganization = NonNullable<
  ReturnType<typeof useReadyOrganizationContext>
>;

export type ParticipantCoordinationAction = {
  userId: string;
  organizationId: string;
  archived: boolean;
};

export type ParticipantCoordinationActionResult =
  | ParticipantCoordinationAction
  | "retry"
  | undefined;

function ReadyParticipantCoordinationActions({
  action,
  onTrigger,
  organization,
  pending,
}: {
  action: ParticipantCoordinationAction;
  onTrigger: (trigger: PageActionTrigger) => void;
  organization: CoordinatingOrganization | null;
  pending: boolean;
}) {
  const t = useTranslations("participations");
  const { setDialog } = useParticipantCoordination();
  if (organization === null) {
    if (!pending) return null;
    return <ParticipantCoordinationActionSkeleton />;
  }
  if (
    organization.userId !== action.userId ||
    organization.organizationId !== action.organizationId
  )
    return null;
  return (
    <PageActionBar
      actions={[
        {
          kind: "command",
          label: t("surface.addRegistered"),
          id: "add-registered-person",
          primary: true,
          disabled: action.archived,
          icon: <LinkIcon aria-hidden="true" />,
          onSelect: (element) => {
            onTrigger(element);
            setDialog("registered");
          },
        },
        {
          kind: "command",
          label: t("surface.inviteEmail"),
          id: "invite-person-email",
          disabled: action.archived,
          icon: <MailPlusIcon aria-hidden="true" />,
          onSelect: (element) => {
            onTrigger(element);
            setDialog("invite");
          },
        },
      ]}
    />
  );
}

export function ParticipantCoordinationActions({
  action,
  onTrigger,
}: {
  action:
    | ParticipantCoordinationAction
    | Promise<ParticipantCoordinationActionResult>;
  onTrigger: (trigger: PageActionTrigger) => void;
}) {
  const resolved = "userId" in action ? action : use(action);
  const session = authClient.useSession();
  const organization = authClient.useActiveOrganization();
  const readyOrganization = useReadyOrganizationContext({
    allowBackgroundRefetch: true,
  });
  if (!resolved) return null;
  if (resolved === "retry") return <ParticipantCoordinationRetry />;
  const pending =
    session.isPending ||
    organization.isPending ||
    session.isRefetching ||
    organization.isRefetching;
  return (
    <ReadyParticipantCoordinationActions
      action={resolved}
      onTrigger={onTrigger}
      organization={readyOrganization}
      pending={pending}
    />
  );
}
