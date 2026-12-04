"use client";

import { useTranslations } from "@greendex/i18n/client";
import { LinkIcon, MailPlusIcon } from "lucide-react";
import { useState } from "react";

import {
  PageActionBar,
  PageActionBarSkeleton,
} from "@/components/page-action-bar";
import type { PageActionTrigger } from "@/components/page-action-bar/types";
import { DeferredPageActions } from "@/components/protected-page-layout";
import { useReadyOrganizationContext } from "@/features/organizations/organization-switch";
import { useParticipantCoordination } from "@/features/participations/components/participant-coordination-frame";
import { authClient } from "@/lib/auth-client";

/**
 * Header action fallback for the Participations page: the same single bar
 * the resolved `PageActionBar` renders, with both buttons sketched. Used
 * through `DeferredPageActions` exactly like every other protected page,
 * so every protected page reserves its header actions the same way.
 */
export function ParticipantCoordinationActionSkeleton() {
  const t = useTranslations("participations");
  return (
    <PageActionBarSkeleton
      actions={[
        {
          id: "add-registered-person",
          label: t("surface.addRegistered"),
          icon: <LinkIcon aria-hidden="true" />,
          variant: "default",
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

function ParticipantCoordinationActions({
  action,
  onTrigger,
  organization,
  pending,
}: {
  action: { userId: string; organizationId: string; archived: boolean };
  onTrigger: (trigger: PageActionTrigger) => void;
  organization: CoordinatingOrganization | null;
  pending: boolean;
}) {
  const t = useTranslations("participations");
  const { setDialog } = useParticipantCoordination();
  if (organization === null) {
    // Rendered directly instead of thrown: a never-settling thrown promise
    // would keep the server response stream open forever (tab spinner that
    // never stops), while the identical skeleton keeps the layout stable.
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

/**
 * Header actions for the Participations page behind the shared deferred
 * seam: skeleton while the organization context is undecided, the real bar
 * once it resolves, nothing when the viewer may not coordinate. Same
 * `DeferredPageActions` mechanism as every other protected page. The latch
 * below keeps confirmed buttons mounted across background refetches (tab
 * focus regains them without a flash); sign-out and errors clear it, and
 * fresh data always wins because it flows through `readyOrganization`.
 */
export function DeferredParticipantCoordinationActions({
  action,
  onTrigger,
}: {
  action?: { userId: string; organizationId: string; archived: boolean };
  onTrigger: (trigger: PageActionTrigger) => void;
}) {
  const session = authClient.useSession();
  const organization = authClient.useActiveOrganization();
  const readyOrganization = useReadyOrganizationContext();
  const [stableOrganization, setStableOrganization] =
    useState<CoordinatingOrganization | null>(null);
  if (readyOrganization && stableOrganization === null) {
    setStableOrganization(readyOrganization);
  } else if (
    readyOrganization === null &&
    stableOrganization !== null &&
    (session.error ||
      organization.error ||
      (!session.data?.user &&
        !organization.data &&
        !session.isPending &&
        !organization.isPending &&
        !session.isRefetching &&
        !organization.isRefetching))
  ) {
    setStableOrganization(null);
  }
  if (!action) return null;
  const pending =
    session.isPending ||
    organization.isPending ||
    session.isRefetching ||
    organization.isRefetching;
  return (
    <DeferredPageActions fallback={<ParticipantCoordinationActionSkeleton />}>
      <ParticipantCoordinationActions
        action={action}
        onTrigger={onTrigger}
        organization={readyOrganization ?? stableOrganization}
        pending={pending}
      />
    </DeferredPageActions>
  );
}
