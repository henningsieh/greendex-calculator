"use client";

import { useTranslations } from "@greendex/i18n/client";
import { useRef, useState, type RefObject } from "react";

import { PageActionBar } from "@/components/page-action-bar";
import type {
  PageAction,
  PageActionTrigger,
} from "@/components/page-action-bar/types";
import { ReasonFieldError } from "@/components/reason-field-error";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useProjectLifecycleActions } from "@/features/projects/use-project-lifecycle-actions";

export function ProjectLifecycleActions({
  projectId,
  focusAfterTransition,
  destination,
}: {
  projectId: string;
  focusAfterTransition: RefObject<HTMLElement | null>;
  destination: PageAction & { kind: "link" };
}) {
  const t = useTranslations("projects");
  const [trigger, setTrigger] = useState<PageActionTrigger | null>(null);
  const workflow = useProjectLifecycleActions(projectId, {
    onTransitioned: () => {
      setTrigger(null);
    },
  });
  const archiveCancel = useRef<HTMLButtonElement>(null);
  const reasonError = workflow.form.formState.errors.reason;
  function openArchive(resolveTrigger: PageActionTrigger) {
    setTrigger(() => resolveTrigger);
    workflow.open("archive");
  }

  function openReopen(resolveTrigger: PageActionTrigger) {
    setTrigger(() => resolveTrigger);
    workflow.open("reopen");
  }

  const lifecycleAction: PageAction | undefined = workflow.canArchive
    ? {
        kind: "command",
        id: "archive-project",
        label: t("workspace.archive"),
        disabled: workflow.pending,
        onSelect: openArchive,
      }
    : workflow.canReopen
      ? {
          kind: "command",
          id: "reopen-project",
          label: `${t("workspace.reopen")}…`,
          disabled: workflow.pending,
          onSelect: openReopen,
        }
      : undefined;

  function finalFocus() {
    return trigger?.() ?? focusAfterTransition.current;
  }

  return (
    <>
      <Dialog
        open={workflow.archiveOpen}
        onOpenChange={(open) => {
          if (!open) workflow.cancel();
        }}
      >
        <DialogContent initialFocus={archiveCancel} finalFocus={finalFocus}>
          <DialogHeader>
            <DialogTitle>{t("workspace.archiveConfirmTitle")}</DialogTitle>
            <DialogDescription>
              {t("workspace.archiveConfirmDescription")}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              ref={archiveCancel}
              type="button"
              variant="outline"
              data-testid="confirm-dialog-cancel"
              disabled={workflow.pending}
              onClick={workflow.cancel}
            >
              {t("create.cancel")}
            </Button>
            <Button
              type="button"
              variant="outline"
              data-testid="confirm-dialog-execute"
              disabled={workflow.archiveDisabled}
              onClick={() => void workflow.execute()}
            >
              {t("workspace.archive")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={workflow.reopenOpen}
        onOpenChange={(open) => {
          if (!open) workflow.cancel();
        }}
      >
        <DialogContent finalFocus={finalFocus}>
          <DialogHeader>
            <DialogTitle>{t("workspace.reopen")}</DialogTitle>
            <DialogDescription>
              {t("workspace.reopenDescription")}
            </DialogDescription>
          </DialogHeader>
          <Label htmlFor="reopen-reason">{t("workspace.reopenReason")}</Label>
          <Textarea
            id="reopen-reason"
            maxLength={2000}
            readOnly={workflow.pending}
            aria-invalid={Boolean(reasonError)}
            aria-describedby={reasonError ? "reopen-reason-error" : undefined}
            {...workflow.form.register("reason", {
              onChange: () => workflow.form.clearErrors("reason"),
              onBlur: () => {
                if (!workflow.form.getValues("reason").trim())
                  workflow.form.setError("reason", {
                    type: "required",
                    message: "reasonInvalid",
                  });
              },
            })}
          />
          {reasonError && (
            <p role="alert" id="reopen-reason-error">
              <ReasonFieldError />
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              disabled={workflow.reopenDisabled}
              data-testid="reopen-project-confirm"
              onClick={() => void workflow.execute()}
            >
              {t("workspace.reopen")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <PageActionBar
        actions={lifecycleAction ? [destination, lifecycleAction] : [destination]}
      />
    </>
  );
}
