"use client";
import { useTranslations } from "@greendex/i18n/client";
import {
  Dialog,
  DialogBackdrop,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@ui-sdk/react/dialog";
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
  LoaderCircleIcon,
} from "lucide-react";
import { useRef, useState } from "react";

import {
  field,
  primary,
} from "@/features/participations/components/spa/panel-controls";
import {
  type Project,
  useWorkspaceAction,
} from "@/features/participations/components/spa/workspace-data";
import { useNotifications } from "@/features/shell/components/notifications";
import { openWorkPanel } from "@/features/shell/components/panel-controls";
import { orpc } from "@/lib/orpc/orpc";
import { ListButton } from "@/ui-sdk/list-controls";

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
  const [dialog, setDialog] = useState<"archive" | "reopen" | null>(null);
  const [reason, setReason] = useState("");
  const notifications = useNotifications();
  const action = useWorkspaceAction(
    t(dialog === "archive" ? "workspace.archiving" : "workspace.reopening"),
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

  function confirm() {
    const projectId = project.id;
    action.mutate(
      async () => {
        if (dialog === "archive") {
          await orpc.projects.archive({ projectId });
          return t("workspace.archiveFeedback");
        }
        await orpc.projects.reopen({ projectId, reason: reason.trim() });
        return t("workspace.reopenFeedback");
      },
      {
        onSuccess: () => setDialog(null),
      },
    );
  }

  return (
    <>
      <Menu>
        <MenuTrigger
          ref={trigger}
          aria-label={t("workspace.actions")}
          data-testid="project-actions"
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
                onSelect={() => {
                  action.reset();
                  setReason("");
                  setDialog(archive ? "archive" : "reopen");
                }}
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
      <Dialog
        open={dialog !== null}
        onOpenChange={(open) => {
          if (!open && !action.isPending) setDialog(null);
        }}
      >
        <DialogBackdrop className="fixed inset-0 z-50 bg-black/45" />
        <DialogContent
          finalFocus={() => trigger.current}
          className="fixed inset-0 z-50 m-auto grid h-fit max-h-[90dvh] w-[min(26rem,92vw)] gap-4 overflow-auto rounded-2xl border border-border bg-popover p-6 text-popover-foreground shadow-xl"
        >
          <DialogTitle className="text-lg font-semibold">
            {t(
              dialog === "archive"
                ? "workspace.archiveConfirmTitle"
                : "workspace.reopen",
            )}
          </DialogTitle>
          <p className="font-medium wrap-anywhere">{project.name}</p>
          <DialogDescription className="text-sm text-muted-foreground">
            {t(
              dialog === "archive"
                ? "workspace.archiveConfirmDescription"
                : "workspace.reopenDescription",
            )}
          </DialogDescription>
          {dialog === "reopen" && (
            <Input
              maxLength={2000}
              className={field}
              disabled={action.isPending}
              aria-label={t("workspace.reopenReason")}
              placeholder={t("workspace.reopenReason")}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <ListButton
              disabled={action.isPending}
              onClick={() => setDialog(null)}
            >
              {t("create.cancel")}
            </ListButton>
            <ListButton
              data-testid="project-confirm"
              aria-busy={action.isPending}
              className={primary + "relative disabled:opacity-100"}
              disabled={
                action.isPending ||
                (dialog === "archive" ? !archive : !reopen || !reason.trim())
              }
              onClick={confirm}
            >
              <span className={action.isPending ? "opacity-0" : undefined}>
                {t(
                  dialog === "archive" ? "workspace.archive" : "workspace.reopen",
                )}
              </span>
              {action.isPending && (
                <LoaderCircleIcon
                  aria-hidden
                  className="absolute motion-safe:animate-spin"
                />
              )}
            </ListButton>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
