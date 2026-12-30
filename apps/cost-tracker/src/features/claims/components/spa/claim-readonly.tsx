"use client";

import { useFormatter, useTranslations } from "@greendex/i18n/client";
import NextLink from "next/link";
import type { ReactNode } from "react";

import { claimTransportLabelKey } from "@/features/claims/claim-presentation";
import { proofDocumentDownloadHref } from "@/features/claims/components/spa/partner-claim-state";

export type ClaimPartyFactsProps = {
  partnerName?: string | null;
  hostingName?: string | null;
  partnerTestId?: string;
  hostingTestId?: string;
};

export function ClaimPartyFacts({
  partnerName,
  hostingName,
  partnerTestId,
  hostingTestId,
}: ClaimPartyFactsProps) {
  const t = useTranslations("claims");
  return (
    <>
      <div className="grid gap-1">
        <dt className="text-xs text-muted-foreground">{t("summary.partner")}</dt>
        <dd className="font-medium wrap-anywhere" data-testid={partnerTestId}>
          {partnerName ?? t("summary.unknown")}
        </dd>
      </div>
      <div className="grid gap-1">
        <dt className="text-xs text-muted-foreground">{t("summary.hosting")}</dt>
        <dd className="font-medium wrap-anywhere" data-testid={hostingTestId}>
          {hostingName ?? t("summary.unknown")}
        </dd>
      </div>
    </>
  );
}

export function ClaimAmountFact({
  amount,
  label,
  labelMessage,
  testId,
}: {
  amount: string | null;
  label: string;
  labelMessage?: string;
  testId: string;
}) {
  const t = useTranslations("claims");
  const format = useFormatter();
  const formatted =
    amount === null
      ? null
      : format.number(Number(amount), {
          style: "currency",
          currency: "EUR",
        });
  return (
    <div className="grid gap-1">
      <dt className="text-xs text-muted-foreground" data-message={labelMessage}>
        {label}
      </dt>
      <dd
        className="font-mono font-medium tabular-nums"
        data-amount={amount ?? ""}
        data-testid={testId}
      >
        {formatted ?? t("summary.notCalculated")}
      </dd>
    </div>
  );
}

export type ClaimProofDocumentFact = {
  id: string;
  originalFileName: string;
  mediaType: string;
  byteSize: number;
};

export function ClaimProofDocumentLink({
  partnershipId,
  document,
  testId = "claim-proof-document",
  className = "inline-flex flex-wrap items-center gap-2 text-primary hover:text-primary-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
}: {
  partnershipId: string;
  document: ClaimProofDocumentFact;
  testId?: string;
  className?: string;
}) {
  const t = useTranslations("claims");
  const format = useFormatter();
  return (
    <NextLink
      className={className}
      data-byte-size={document.byteSize}
      data-document-id={document.id}
      data-media-type={document.mediaType}
      data-testid={testId}
      download
      href={proofDocumentDownloadHref(partnershipId, document.id)}
      prefetch={false}
    >
      <span className="wrap-anywhere">{document.originalFileName}</span>
      <span className="text-xs text-muted-foreground">
        {format.number(document.byteSize)} {t("review.bytes")}
      </span>
    </NextLink>
  );
}

function AllocationLabel({
  method,
  percentage,
  amountEur,
}: {
  method: string;
  percentage: string | null;
  amountEur: string | null;
}) {
  const t = useTranslations("claims");
  const format = useFormatter();
  const amount =
    amountEur === null
      ? null
      : format.number(Number(amountEur), {
          style: "currency",
          currency: "EUR",
        });
  const percent =
    percentage === null
      ? null
      : format.number(Number(percentage) / 100, {
          maximumFractionDigits: 6,
          style: "percent",
        });
  if (method === "equal")
    return (
      <>
        {t("review.equalShare")}
        {amount ? ` · ${amount}` : ""}
      </>
    );
  if (method === "percentage")
    return (
      <>
        {t("review.allocationPercentage")}
        {percent ? `: ${percent}` : ""}
        {amount ? ` · ${amount}` : ""}
      </>
    );
  return (
    <>
      {t("review.allocationAmount")}
      {amount ? `: ${amount}` : ""}
    </>
  );
}

export type ClaimCostAllocationFact = {
  participantId: string;
  participantName: string;
  percentage: string | null;
  amountEur: string | null;
};

export type ClaimCostEntryFact = {
  id: string;
  transportProfile: string;
  amountEur: string;
  allocationMethod: string;
  allocations: readonly ClaimCostAllocationFact[];
  documents: readonly ClaimProofDocumentFact[];
};

export function ClaimCostList({
  entries,
  partnershipId,
  entryTestId = "claim-cost-entry",
  emptyDocumentLabel,
  renderEntryAction,
}: {
  entries: readonly ClaimCostEntryFact[];
  partnershipId: string;
  entryTestId?: string;
  emptyDocumentLabel?: string;
  renderEntryAction?: (entry: ClaimCostEntryFact) => ReactNode;
}) {
  const t = useTranslations("claims");
  const format = useFormatter();
  if (!entries.length) return null;
  return (
    <ul className="space-y-4">
      {entries.map((entry) => (
        <li
          className="rounded-xl border border-border bg-card p-4"
          data-allocation-method={entry.allocationMethod}
          data-amount-eur={entry.amountEur}
          data-entry-id={entry.id}
          data-testid={entryTestId}
          data-transport-profile={entry.transportProfile}
          id={`cost-${entry.id}`}
          key={entry.id}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold">
              {t(claimTransportLabelKey(entry.transportProfile))}
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-medium tabular-nums">
                {format.number(Number(entry.amountEur), {
                  style: "currency",
                  currency: "EUR",
                })}
              </span>
              {renderEntryAction?.(entry)}
            </div>
          </div>
          <ul className="mt-3 space-y-1 text-sm">
            {entry.allocations.map((allocation) => (
              <li
                className="flex flex-wrap justify-between gap-2"
                data-amount-eur={allocation.amountEur ?? ""}
                data-participant-id={allocation.participantId}
                data-percentage={allocation.percentage ?? ""}
                data-testid="claim-allocation"
                key={allocation.participantId}
              >
                <span className="font-medium wrap-anywhere">
                  {allocation.participantName}
                </span>
                <span className="text-muted-foreground">
                  <AllocationLabel
                    amountEur={allocation.amountEur}
                    method={entry.allocationMethod}
                    percentage={allocation.percentage}
                  />
                </span>
              </li>
            ))}
          </ul>
          {entry.documents.length > 0 ? (
            <div className="mt-3 border-t border-border pt-3">
              <h4 className="text-xs font-medium text-muted-foreground">
                {t("document.proofDocuments")}
              </h4>
              <ul className="mt-1 space-y-1 text-sm">
                {entry.documents.map((document) => (
                  <li key={document.id}>
                    <ClaimProofDocumentLink
                      document={document}
                      partnershipId={partnershipId}
                    />
                  </li>
                ))}
              </ul>
            </div>
          ) : emptyDocumentLabel ? (
            <p className="mt-3 border-t border-border pt-3 text-sm text-muted-foreground">
              {emptyDocumentLabel}
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export type ClaimJourneyFact = {
  participantName?: string | null;
  origin: string;
  destination: string;
  tripType: string;
  erasmusDistanceKm: string;
};

export function ClaimJourneyFacts({
  journey,
  showParticipant = true,
}: {
  journey: ClaimJourneyFact;
  showParticipant?: boolean;
}) {
  const t = useTranslations("claims");
  const format = useFormatter();
  return (
    <div className="min-w-0 space-y-1">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        {showParticipant && journey.participantName ? (
          <span className="font-medium wrap-anywhere">
            {journey.participantName}
          </span>
        ) : (
          <span />
        )}
        <span className="text-xs text-muted-foreground">
          {t(
            journey.tripType === "round-trip"
              ? "workspace.journey.roundTrip"
              : "workspace.journey.oneWay",
          )}
        </span>
      </div>
      <p className="wrap-anywhere text-muted-foreground">
        {journey.origin} → {journey.destination}
      </p>
      <p className="font-mono text-xs text-muted-foreground">
        {format.number(Number(journey.erasmusDistanceKm), {
          maximumFractionDigits: 2,
        })}{" "}
        {t("review.km")}
      </p>
    </div>
  );
}
