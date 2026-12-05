"use client";

import { useTranslations } from "@greendex/i18n/client";
import { useSuspenseQueries } from "@tanstack/react-query";
import { LinkIcon, MailPlusIcon } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";

import {
  AddActionsMenu,
  SmallAddActionsMenuSkeleton,
} from "@/components/add-actions-menu";
import { PageActionBar } from "@/components/page-action-bar";
import type {
  PageAction,
  PageActionTrigger,
} from "@/components/page-action-bar/types";
import { AssignOrganizationDialog } from "@/features/partnerships/components/project-partnership-assigner";
import { CreateSetupLinkDialog } from "@/features/partnerships/components/setup-link";
import { orpcQuery } from "@/lib/orpc/orpc";

const addPartnerLabel = "setup.addPartner";

export function SecondaryPartnershipActionsSkeleton() {
  const t = useTranslations("partnerships");
  return (
    <SmallAddActionsMenuSkeleton
      label={t(addPartnerLabel)}
      testId="partnership-actions-menu-loading"
    />
  );
}

/**
 * Partnership actions menu: one menu button carrying both setup dialogs.
 * The trigger keeps the primary call to action ("Partner einladen" with a
 * chevron); the menu lists both flows as non-wrapping options. One control
 * replaces the former button-plus-overflow pair, so the two look-alike
 * triggers never compete again.
 *
 * The labels carry the interaction language: "…" marks dialog openers
 * (input dialogs, not confirmations), "→" on links marks navigation.
 */
export function PartnershipActions({
  projectId,
  organizationId,
  tone = "primary",
  pageActions = false,
}: {
  /** Preselects the Hosted Project (and locks it) for both dialogs. */
  projectId?: string;
  /** Preselects the Partner Organization (and locks it) for assignment. */
  organizationId?: string;
  /** Secondary card contexts use the compact outline trigger. */
  tone?: "primary" | "secondary";
  pageActions?: boolean;
} = {}) {
  const t = useTranslations("partnerships");
  const [projects, organizations] = useSuspenseQueries({
    queries: [
      orpcQuery.projects.listHostedOptions.queryOptions({
        meta: { costTrackerORPC: true },
      }),
      orpcQuery.organizations.listOptions.queryOptions({
        meta: { costTrackerORPC: true },
      }),
    ],
  });
  const [inviteOpen, setInviteOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const trigger = useRef<PageActionTrigger>(null);
  const fallback = useRef<HTMLDivElement>(null);
  const finalFocus = () => trigger.current?.() ?? fallback.current;
  const small = tone === "secondary";
  const items = [
    {
      label: t("setup.invitePartner"),
      icon: <MailPlusIcon aria-hidden="true" />,
      testId: "new-setup-link",
      onSelect: () => setInviteOpen(true),
    },
    {
      label: t("setup.assignPartner"),
      icon: <LinkIcon aria-hidden="true" />,
      testId: "assign-organization",
      onSelect: () => setAssignOpen(true),
    },
  ];
  const actions = items.map((item, index): PageAction => ({
    kind: "command",
    id: item.testId,
    label: item.label,
    icon: item.icon,
    primary: index === 0,
    onSelect: (element) => {
      trigger.current = element;
      item.onSelect();
    },
  }));

  return (
    <>
      {pageActions ? (
        <div ref={fallback} tabIndex={-1}>
          <PageActionBar actions={actions} />
        </div>
      ) : (
        <AddActionsMenu
          label={t(addPartnerLabel)}
          testId="partnership-actions-menu"
          small={small}
          wrapOnNarrow={!projectId && !organizationId && !small}
          items={items}
        />
      )}
      <CreateSetupLinkDialog
        finalFocus={pageActions ? finalFocus : undefined}
        onOpenChange={setInviteOpen}
        open={inviteOpen}
        projectId={projectId}
        projects={projects.data}
        showTrigger={false}
      />
      <AssignOrganizationDialog
        finalFocus={pageActions ? finalFocus : undefined}
        onOpenChange={setAssignOpen}
        open={assignOpen}
        organizationId={organizationId}
        projectId={projectId}
        projects={projects.data}
        organizations={organizations.data}
        showTrigger={false}
      />
    </>
  );
}

/**
 * Inline partnership shortcuts for empty states: two prose-styled links
 * ("… Neuen Partner einladen oder bestehenden Partner zuweisen") that open
 * the Invite and Assign dialogs in place instead of navigating away. Used
 * where buttons would overpower an otherwise quiet empty state.
 */
export function PartnershipShortcutLinks({
  projectId,
}: {
  /** Preselects the Hosted Project (and locks it) for both dialogs. */
  projectId?: string;
} = {}) {
  const t = useTranslations("partnerships");
  const [projects, organizations] = useSuspenseQueries({
    queries: [
      orpcQuery.projects.listHostedOptions.queryOptions({
        meta: { costTrackerORPC: true },
      }),
      orpcQuery.organizations.listOptions.queryOptions({
        meta: { costTrackerORPC: true },
      }),
    ],
  });
  const [inviteOpen, setInviteOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const invite = (label: ReactNode) => (
    <button
      className="font-medium underline decoration-brand underline-offset-4 hover:decoration-2"
      data-testid="invite-partnership-link"
      onClick={() => setInviteOpen(true)}
      type="button"
    >
      {label}
    </button>
  );
  const assign = (label: ReactNode) => (
    <button
      className="font-medium underline decoration-brand underline-offset-4 hover:decoration-2"
      data-testid="assign-partnership-link"
      onClick={() => setAssignOpen(true)}
      type="button"
    >
      {label}
    </button>
  );
  return (
    <>
      {projectId ? (
        <>
          {invite(t("setup.invitePartner"))} {t("setup.orSeparator")}{" "}
          {assign(t("setup.assignPartner"))}
        </>
      ) : (
        t.rich("manager.noneWithActions", {
          invite,
          assign,
          strong: (label) => <strong>{label}</strong>,
        })
      )}
      <CreateSetupLinkDialog
        onOpenChange={setInviteOpen}
        open={inviteOpen}
        projectId={projectId}
        projects={projects.data}
        showTrigger={false}
      />
      <AssignOrganizationDialog
        onOpenChange={setAssignOpen}
        open={assignOpen}
        projectId={projectId}
        projects={projects.data}
        organizations={organizations.data}
        showTrigger={false}
      />
    </>
  );
}
