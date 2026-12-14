"use client";
import { useTranslations } from "@greendex/i18n/client";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from "@ui-sdk/react/menu";
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  EllipsisIcon,
  LinkIcon,
} from "lucide-react";
import { useRef, useState } from "react";

import { field } from "@/features/participations/components/spa/panel-controls";
import {
  type Project,
  useWorkspaceAction,
} from "@/features/participations/components/spa/workspace-data";
import { ReopenProjectInputSchema } from "@/features/projects/validation-schemas";
import { useConfirmation } from "@/features/shell/components/confirmation-provider";
import { useNotifications } from "@/features/shell/components/notifications";
import { openWorkPanel } from "@/features/shell/components/panel-controls";
import { orpc } from "@/lib/orpc/orpc";

import { ProjectManagementLabel } from "./project-management-label";

import motion from "@/ui-sdk/motion.module.css";

export function openProjectTab(element: Element, section: "people" | "manage") {
  openWorkPanel(element);
  const tab = element
    .closest("[data-shell]")
    ?.querySelector<HTMLElement>(
      '[data-shell-panel] [data-project-tab="' + section + '"]',
    );
  tab?.click();
  tab?.focus();
}

const item =
  "flex min-h-9 cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground [&_svg]:size-4 [&_svg]:shrink-0";

export function ProjectActions({ project }: { project: Project }) {
  const t = useTranslations("projects");
  const trigger = useRef<HTMLButtonElement>(null);
  const confirm = useConfirmation();
  const [retryReason, setRetryReason] = useState("");
  const notifications = useNotifications();
  const action = useWorkspaceAction(
    t(project.archived ? "workspace.reopening" : "workspace.archiving"),
  );
  const hosted = project.relationship === "hosted";
  const archive = hosted && project.canArchive && project.status === "ready";
  const reopen = hosted && project.canReopen && project.archived;

  async function copy() {
    try {
      const url = new URL(window.location.pathname, window.location.origin);
      await navigator.clipboard.writeText(url.href);
      notifications.show(t("workspace.linkCopied"));
    } catch {
      notifications.show({ type: "error", title: t("workspace.copyFailed") });
    }
  }

  function requestLifecycleConfirmation() {
    const { id: projectId, name } = project;
    void confirm({
      title: t(archive ? "workspace.archiveConfirmTitle" : "workspace.reopen"),
      description: t(
        archive
          ? "workspace.archiveConfirmDescription"
          : "workspace.reopenDescription",
      ),
      confirmText: t(archive ? "workspace.archive" : "workspace.reopen"),
      returnFocus: () => trigger.current,
      body: (
        <>
          <p className="font-medium wrap-anywhere">{name}</p>
          {!archive && (
            <Field className="grid gap-1.5">
              <FieldLabel className="text-sm font-medium">
                {t("workspace.reopenReason")}
              </FieldLabel>
              <Input
                name="reason"
                defaultValue={retryReason}
                required
                pattern=".*\S.*"
                maxLength={
                  ReopenProjectInputSchema.shape.reason.maxLength ?? undefined
                }
                className={field}
              />
            </Field>
          )}
        </>
      ),
      onConfirm: (payload) => {
        if (archive) {
          action.mutate(async () => {
            await orpc.projects.archive({ projectId });
            return t("workspace.archiveFeedback");
          });
          return;
        }
        const reason = payload.get("reason");
        if (typeof reason !== "string") return;
        const input = ReopenProjectInputSchema.safeParse({ projectId, reason });
        if (!input.success) return;
        setRetryReason("");
        action.mutate(
          async () => {
            await orpc.projects.reopen(input.data);
            return t("workspace.reopenFeedback");
          },
          { onError: () => setRetryReason(reason) },
        );
      },
    });
  }

  return (
    <Menu>
      <MenuTrigger
        ref={trigger}
        aria-label={t("workspace.actions")}
        data-testid="project-actions"
        aria-busy={action.isPending}
        className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border bg-card text-foreground hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring data-open:bg-accent"
      >
        <EllipsisIcon className="size-5" aria-hidden />
      </MenuTrigger>
      <MenuContent
        align="end"
        sideOffset={6}
        className={
          motion.popup +
          "z-50 min-w-52 rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-lg"
        }
      >
        <MenuItem value="copy" className={item} onSelect={copy}>
          <LinkIcon aria-hidden />
          {t("workspace.copyLink")}
        </MenuItem>
        <MenuItem
          value="manage"
          data-testid="project-open-management"
          className={item}
          onSelect={() => {
            if (trigger.current) openProjectTab(trigger.current, "manage");
          }}
        >
          <ProjectManagementLabel hosted={hosted} />
        </MenuItem>
        {(archive || reopen) && (
          <>
            <MenuSeparator className="my-1 h-px bg-border" />
            <MenuItem
              value={archive ? "archive" : "reopen"}
              data-testid="project-lifecycle"
              className={item}
              aria-haspopup="dialog"
              disabled={action.isPending}
              onSelect={requestLifecycleConfirmation}
            >
              {archive ? (
                <ArchiveIcon aria-hidden />
              ) : (
                <ArchiveRestoreIcon aria-hidden />
              )}
              {t(archive ? "workspace.archive" : "workspace.reopen")}
            </MenuItem>
          </>
        )}
      </MenuContent>
    </Menu>
  );
}
