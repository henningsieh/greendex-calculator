"use client";

import { useFormatter, useTranslations } from "@greendex/i18n/client";
import { useDateFormat } from "@greendex/i18n/datetime/client";
import type { RefObject } from "react";

import { ClaimStatusBadge } from "@/features/claims/components/spa/claim-status-badge";
import {
  partnerClaimAmount,
  partnerClaimAmountLabel,
} from "@/features/claims/components/spa/partner-claim-state";
import type {
  PartnerClaim,
  PartnerClaimHistory,
  PartnerClaimPeople,
  PartnerClaimPreview,
} from "@/features/claims/types";
import type { Partner } from "@/features/participations/components/spa/workspace-data";

export function PartnerClaimSummary({
  project,
  draft,
  preview,
  organizationNames,
  history,
  statusHeading,
}: {
  project: Partner;
  draft: PartnerClaim;
  preview: PartnerClaimPreview;
  organizationNames: PartnerClaimPeople["organizationNames"];
  history: PartnerClaimHistory;
  statusHeading: RefObject<HTMLHeadingElement | null>;
}) {
  const t = useTranslations("claims");
  const format = useFormatter();
  const dateFormat = useDateFormat();
  const amount = partnerClaimAmount(draft, preview);
  const submittedAt =
    history.findLast(
      (event) =>
        event.eventType === "submitted" || event.eventType === "resubmitted",
    )?.occurredAt ?? null;

  return (
    <header className="space-y-4 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2
            ref={statusHeading}
            tabIndex={-1}
            data-testid="partner-claim-status-heading"
            className="text-lg font-semibold wrap-anywhere focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {t("workspace.label")}
          </h2>
          <p className="mt-1 text-sm wrap-anywhere text-muted-foreground">
            {project.name}
          </p>
        </div>
        <ClaimStatusBadge status={draft?.status ?? null} />
      </div>
      <dl className="grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted-foreground">
            {t("summary.partner")}
          </dt>
          <dd className="font-medium wrap-anywhere">
            {organizationNames.partner ?? t("summary.unknown")}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">
            {t("summary.hosting")}
          </dt>
          <dd className="font-medium wrap-anywhere">
            {organizationNames.host ?? t("summary.unknown")}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">
            {t(partnerClaimAmountLabel(draft?.status ?? null))}
          </dt>
          <dd
            className="font-mono font-medium tabular-nums"
            data-testid="partner-claim-summary-amount"
            data-amount={amount}
          >
            {amount === null
              ? t("summary.notCalculated")
              : format.number(Number(amount), {
                  style: "currency",
                  currency: "EUR",
                })}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">
            {t("summary.submitted")}
          </dt>
          <dd>
            {submittedAt ? (
              <time dateTime={submittedAt.toISOString()}>
                {dateFormat.format(submittedAt, "dateTime.short")}
              </time>
            ) : (
              t("summary.notSubmitted")
            )}
          </dd>
        </div>
      </dl>
    </header>
  );
}

export function PartnerClaimNotices({
  draft,
  history,
  archived,
  locked,
}: {
  draft: PartnerClaim;
  history: PartnerClaimHistory;
  archived: boolean;
  locked: boolean;
}) {
  const t = useTranslations("claims");
  const correctionReason = history.findLast(
    (event) => event.eventType === "correction_requested",
  )?.reason;
  const rejectionReason = history.findLast(
    (event) => event.eventType === "rejected",
  )?.reason;

  return (
    <>
      {archived && (
        <p
          data-testid="partner-claim-archived"
          className="block rounded-lg border border-border bg-muted/40 p-3 text-muted-foreground"
        >
          {t("workspace.archived")}
        </p>
      )}
      {!draft && !archived && (
        <p
          data-testid="partner-claim-no-draft"
          className="block rounded-lg border border-border bg-muted/40 p-3 text-muted-foreground"
        >
          {t("workspace.noDraft")}
        </p>
      )}
      {locked && !archived && (
        <p
          data-testid="partner-claim-locked"
          className="block rounded-lg border border-border bg-muted/40 p-3 text-muted-foreground"
        >
          {t("workspace.locked")}
        </p>
      )}
      {draft?.status === "correction_requested" && (
        <section
          aria-live="polite"
          data-testid="partner-claim-correction"
          className="space-y-2 rounded-lg border border-primary/40 bg-primary/5 p-3"
        >
          <h3 className="font-semibold">
            {t("workspace.notice.correctionRequested")}
          </h3>
          <p
            data-testid="partner-claim-correction-reason"
            data-reason={correctionReason ?? ""}
            className="wrap-anywhere"
          >
            {correctionReason ?? t("workspace.copy.correctionHistory")}
          </p>
          <p className="text-muted-foreground">
            {t("workspace.notice.correctionBody")}
          </p>
        </section>
      )}
      {draft?.status === "rejected" && (
        <section
          aria-live="polite"
          className="space-y-2 rounded-lg border border-destructive/40 bg-destructive/5 p-3"
        >
          <h3 className="font-semibold">{t("workspace.notice.rejected")}</h3>
          <p className="wrap-anywhere">
            {rejectionReason ?? t("workspace.copy.rejectionHistory")}
          </p>
          <p className="text-muted-foreground">
            {t("workspace.notice.rejectedBody")}
          </p>
        </section>
      )}
      {(draft?.status === "approved" || draft?.status === "paid") && (
        <p className="block rounded-lg border border-border bg-muted/40 p-3">
          {t(
            draft.status === "paid"
              ? "workspace.notice.paid"
              : "workspace.notice.approved",
          )}
        </p>
      )}
    </>
  );
}
