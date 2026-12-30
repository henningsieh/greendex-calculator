"use client";

import { useFormatter, useTranslations } from "@greendex/i18n/client";
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@ui-sdk/react/alert-dialog";
import { Button } from "@ui-sdk/react/button";
import { CheckIcon, CircleDashedIcon, LoaderCircleIcon } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";

import {
  ClaimErrorAlert,
  claimPrimaryActionClass,
  claimSecondaryActionClass,
  claimSectionClass,
} from "@/features/claims/components/spa/claim-form-controls";
import {
  claimChecklistAnchor,
  partnerSubmissionReady,
} from "@/features/claims/components/spa/partner-claim-state";
import type { claimSubmissionAction } from "@/features/claims/types";
import type { PartnerClaim, PartnerClaimPreview } from "@/features/claims/types";
import { useNotifications } from "@/features/shell/components/notifications";
import { ChecklistFieldIssueSchema } from "@/lib/orpc/error-contract";
import { ErrorDetail } from "@/lib/orpc/error-presentation";
import { orpc } from "@/lib/orpc/orpc";
import { cn } from "@/lib/utils";

const itemLabelKeys = {
  payoutAccount: "submission.item.payoutAccount",
  entries: "submission.item.entries",
  entryDetails: "submission.item.entryDetails",
  proofDocuments: "submission.item.proofDocuments",
  participations: "submission.item.participations",
  journeys: "submission.item.journeys",
  fundingRules: "submission.item.fundingRules",
} as const;

export function PartnerClaimSubmission({
  partnershipId,
  draft,
  preview,
  action,
  disabled = false,
  refresh,
  focusAfterSubmit,
}: {
  partnershipId: string;
  draft: PartnerClaim;
  preview: NonNullable<PartnerClaimPreview>;
  action: ReturnType<typeof claimSubmissionAction>;
  disabled?: boolean;
  refresh: () => Promise<void>;
  focusAfterSubmit: () => HTMLElement | null;
}) {
  const t = useTranslations("claims");
  const format = useFormatter();
  const notifications = useNotifications();
  const cancel = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const submitted = useRef(false);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<{ error: unknown } | null>(null);
  const ready = partnerSubmissionReady(draft, preview);
  const canSubmit = ready && !disabled;
  const submitDisabled = !canSubmit || pending;
  const amount =
    preview.calculatedReimbursementEur === null
      ? null
      : format.number(Number(preview.calculatedReimbursementEur), {
          style: "currency",
          currency: "EUR",
        });

  async function submit() {
    if (submitDisabled) return;
    setPending(true);
    setError(null);
    try {
      await orpc.claims.submit({ partnershipId });
      notifications.show(t("submission.toast.submitted"));
      submitted.current = true;
      setOpen(false);
      requestAnimationFrame(() => focusAfterSubmit()?.focus());
      await refresh();
    } catch (cause) {
      setError({ error: cause });
    } finally {
      setPending(false);
    }
  }

  return (
    <section
      aria-labelledby="claim-submission-title"
      className={claimSectionClass}
      data-testid="partner-claim-submission"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 id="claim-submission-title" className="text-lg font-semibold">
          {t("submission.title")}
        </h2>
        <span
          className={cn(
            "inline-flex items-center gap-1.5 text-xs font-medium",
            ready ? "text-success" : "text-muted-foreground",
          )}
        >
          {ready ? (
            <CheckIcon aria-hidden className="size-3.5" />
          ) : (
            <CircleDashedIcon aria-hidden className="size-3.5" />
          )}
          {t(ready ? "submission.readyToSubmit" : "submission.inProgress")}
        </span>
      </div>
      <div className="rounded-lg bg-muted/50 p-4">
        <p className="text-xs font-medium text-muted-foreground">
          {t("submission.estimatedReimbursement")}
        </p>
        <p
          className="mt-1 font-mono text-2xl tabular-nums"
          data-testid="partner-claim-estimated-amount"
          data-reimbursement={String(preview.calculatedReimbursementEur)}
          data-state={amount === null ? "unavailable" : "available"}
        >
          {amount ?? t("submission.unavailable")}
        </p>
        <p className="mt-2 text-xs/relaxed text-muted-foreground">
          {t("submission.payableHelp")}
        </p>
      </div>
      <ul
        aria-label={t("submission.checklistLabel")}
        className="divide-y divide-border"
        data-testid="partner-claim-checklist"
      >
        {preview.items.map((item) => (
          <li
            key={item.key}
            className="flex gap-3 py-3"
            data-check={item.key}
            data-state={item.passed ? "passed" : "failed"}
          >
            <span
              className={cn(
                "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full",
                item.passed
                  ? "bg-primary/10 text-primary"
                  : "bg-muted text-muted-foreground",
              )}
            >
              {item.passed ? (
                <CheckIcon aria-hidden className="size-3.5" />
              ) : (
                <CircleDashedIcon aria-hidden className="size-3.5" />
              )}
            </span>
            <div className="min-w-0 flex-1 space-y-2">
              <p className="text-sm font-medium">
                {t(itemLabelKeys[item.key])}{" "}
                <span className="sr-only">
                  {t(item.passed ? "submission.done" : "submission.open")}
                </span>
              </p>
              {item.gaps.map((gap, index) => {
                const parsed = ChecklistFieldIssueSchema.safeParse(gap);
                if (!parsed.success)
                  return (
                    <p
                      className="text-sm text-muted-foreground"
                      key={`invalid-${index}`}
                    >
                      <ErrorDetail issue={null} />
                    </p>
                  );
                const issue = parsed.data;
                return (
                  <p
                    className="text-sm text-muted-foreground"
                    key={`${issue.path.join(".")}-${issue.id}`}
                  >
                    <Link
                      className="text-primary hover:text-primary/80 focus-visible:ring-2 focus-visible:ring-ring"
                      data-testid={`partner-submission-gap-${issue.path.join("-")}`}
                      href={`#${claimChecklistAnchor(issue.path)}`}
                    >
                      {t("submission.goToGap")}: <ErrorDetail issue={issue} />
                    </Link>
                  </p>
                );
              })}
            </div>
          </li>
        ))}
      </ul>
      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          if (!pending) {
            setError(null);
            setOpen(next);
          }
        }}
      >
        <AlertDialogTrigger
          ref={trigger}
          data-testid="partner-claim-submit"
          disabled={submitDisabled}
          className={`${claimPrimaryActionClass} w-full`}
        >
          {t(action === "resubmit" ? "submission.resubmit" : "submission.submit")}
        </AlertDialogTrigger>
        <AlertDialogBackdrop className="fixed inset-0 bg-black/45" />
        <AlertDialogContent
          initialFocus={() => cancel.current}
          finalFocus={() =>
            submitted.current ? focusAfterSubmit() : trigger.current
          }
          className="fixed inset-x-0 top-0 bottom-(--keyboard-inset,0px) m-auto grid h-fit max-h-[calc(100dvh-var(--keyboard-inset,0px)-2rem)] w-[calc(100%-2rem)] max-w-md gap-4 overflow-auto rounded-2xl border border-border bg-popover p-4 text-popover-foreground shadow-xl sm:p-6"
        >
          <AlertDialogTitle className="text-lg font-semibold wrap-anywhere">
            {t(
              action === "resubmit" ? "submission.resubmit" : "submission.submit",
            )}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-sm text-muted-foreground">
            {t("submission.confirmDescription")}
          </AlertDialogDescription>
          <ClaimErrorAlert error={error} />
          <div className="flex flex-wrap justify-end gap-2">
            <AlertDialogClose
              ref={cancel}
              data-testid="partner-claim-submit-cancel"
              disabled={pending}
              className={claimSecondaryActionClass}
            >
              {t("submission.cancel")}
            </AlertDialogClose>
            <Button
              type="button"
              data-testid="partner-claim-submit-confirm"
              data-agent-confirm={t("submission.confirmDescription")}
              disabled={submitDisabled}
              aria-busy={pending}
              className={claimPrimaryActionClass}
              onClick={() => void submit()}
            >
              {pending && (
                <LoaderCircleIcon
                  aria-hidden
                  className="size-4 motion-safe:animate-spin"
                />
              )}
              {t(
                pending
                  ? "submission.pending"
                  : action === "resubmit"
                    ? "submission.resubmitConfirm"
                    : "submission.confirm",
              )}
            </Button>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
