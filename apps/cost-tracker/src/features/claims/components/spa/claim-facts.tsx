"use client";

import { useFormatter, useTranslations } from "@greendex/i18n/client";
import NextLink from "next/link";

import { ClaimStatusBadge } from "@/features/claims/components/spa/claim-status-badge";
import type { Outputs } from "@/lib/orpc/router";

type Details = Outputs["claims"]["getReviewDetails"];
type Claim = NonNullable<Outputs["claims"]["getDraft"]>;

const transportKeys = {
  boat: "transport.boat",
  bus: "transport.bus",
  car: "transport.car",
  electricCar: "transport.electricCar",
  plane: "transport.plane",
  train: "transport.train",
} as const;

function transportLabelKey(profile: string) {
  return (
    transportKeys[profile as keyof typeof transportKeys] ?? "transport.train"
  );
}

function amountLabelKey(status: Claim["status"] | undefined) {
  if (status === "approved" || status === "paid") return "review.approvedAmount";
  if (status === "submitted") return "review.estimatedReimbursement";
  if (status === "correction_requested" || status === "rejected")
    return "review.lastSubmittedAmount";
  return "review.estimatedReimbursement";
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

export function ClaimFacts({
  claim,
  details,
  headingLevel = 1,
  partnershipId,
}: {
  claim: Claim | null;
  details: Details;
  headingLevel?: 1 | 2;
  partnershipId: string;
}) {
  const t = useTranslations("claims");
  const format = useFormatter();
  const amount = claim?.reimbursementAmountEur ?? details.reimbursementAmountEur;
  const formattedAmount =
    amount === null
      ? null
      : format.number(Number(amount), {
          style: "currency",
          currency: "EUR",
        });
  const Heading = headingLevel === 1 ? "h1" : "h2";

  return (
    <article
      data-testid="claim-document"
      data-partnership-id={partnershipId}
      className="space-y-8"
    >
      <header className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <Heading className="min-w-0 text-2xl font-semibold tracking-tight wrap-anywhere sm:text-3xl">
            {details.projectName}
          </Heading>
          <ClaimStatusBadge status={claim?.status ?? null} />
        </div>
        <dl className="grid gap-3 border-y border-border py-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <div className="grid gap-1">
            <dt className="text-xs text-muted-foreground">
              {t("summary.partner")}
            </dt>
            <dd className="font-medium wrap-anywhere" data-testid="claim-partner">
              {details.organizationName}
            </dd>
          </div>
          <div className="grid gap-1">
            <dt className="text-xs text-muted-foreground">
              {t("summary.hosting")}
            </dt>
            <dd className="font-medium wrap-anywhere" data-testid="claim-hosting">
              {details.hostingOrganizationName}
            </dd>
          </div>
          <div className="grid gap-1">
            <dt
              className="text-xs text-muted-foreground"
              data-message={amountLabelKey(claim?.status)}
            >
              {t(amountLabelKey(claim?.status))}
            </dt>
            <dd
              className="font-mono font-medium tabular-nums"
              data-amount={amount ?? ""}
              data-testid="claim-amount"
            >
              {formattedAmount ?? t("summary.notCalculated")}
            </dd>
          </div>
        </dl>
        <section
          aria-label={t("review.payoutTitle")}
          className="rounded-xl border border-border bg-card p-4"
          data-state={details.payoutAccount ? "present" : "empty"}
          data-testid="claim-payout"
        >
          <h2 className="text-sm font-semibold">{t("review.payoutTitle")}</h2>
          {details.payoutAccount ? (
            <dl
              className="mt-3 grid gap-2 text-sm sm:grid-cols-3"
              data-testid="claim-payout-account"
            >
              <div>
                <dt className="text-xs text-muted-foreground">
                  {t("document.accountHolder")}
                </dt>
                <dd
                  className="font-medium wrap-anywhere"
                  data-testid="claim-payout-holder"
                >
                  {details.payoutAccount.accountHolder}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">
                  {t("document.iban")}
                </dt>
                <dd
                  className="font-mono wrap-anywhere"
                  data-iban={details.payoutAccount.iban}
                  data-testid="claim-payout-iban"
                >
                  {details.payoutAccount.iban}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">
                  {t("document.bic")}
                </dt>
                <dd
                  className="font-mono wrap-anywhere"
                  data-bic={details.payoutAccount.bic ?? ""}
                  data-testid="claim-payout-bic"
                >
                  {details.payoutAccount.bic ?? "—"}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">
              {t("review.noPayoutAccount")}
            </p>
          )}
        </section>
      </header>

      <section
        aria-label={t("review.costsAndDocuments")}
        className="space-y-4"
        data-testid="claim-costs"
      >
        <div>
          <h2 className="text-lg font-semibold">
            {t("review.costsAndDocuments")}
          </h2>
          <p className="text-sm text-muted-foreground">{t("document.caption")}</p>
        </div>
        {details.entries.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("review.noCosts")}</p>
        ) : (
          <ul className="space-y-4">
            {details.entries.map((entry) => (
              <li
                key={entry.id}
                className="rounded-xl border border-border bg-card p-4"
                data-allocation-method={entry.allocationMethod}
                data-amount-eur={entry.amountEur}
                data-testid="claim-cost-entry"
                data-transport-profile={entry.transportProfile}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-sm font-semibold">
                    {t(transportLabelKey(entry.transportProfile))}
                  </h3>
                  <span className="font-mono text-sm font-medium tabular-nums">
                    {format.number(Number(entry.amountEur), {
                      style: "currency",
                      currency: "EUR",
                    })}
                  </span>
                </div>
                <ul className="mt-3 space-y-1 text-sm">
                  {entry.allocations.map((allocation) => (
                    <li
                      key={allocation.participantId}
                      className="flex flex-wrap justify-between gap-2"
                      data-amount-eur={allocation.amountEur ?? ""}
                      data-participant-id={allocation.participantId}
                      data-percentage={allocation.percentage ?? ""}
                      data-testid="claim-allocation"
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
                {entry.documents.length > 0 && (
                  <div className="mt-3 border-t border-border pt-3">
                    <h4 className="text-xs font-medium text-muted-foreground">
                      {t("document.proofDocuments")}
                    </h4>
                    <ul className="mt-1 space-y-1 text-sm">
                      {entry.documents.map((document) => (
                        <li key={document.id}>
                          <NextLink
                            className="inline-flex flex-wrap items-center gap-2 text-primary hover:text-primary-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                            data-byte-size={document.byteSize}
                            data-document-id={document.id}
                            data-media-type={document.mediaType}
                            data-testid="claim-proof-document"
                            download
                            href={`/api/proof-documents?partnershipId=${encodeURIComponent(partnershipId)}&documentId=${encodeURIComponent(document.id)}`}
                            prefetch={false}
                          >
                            <span className="wrap-anywhere">
                              {document.originalFileName}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {format.number(document.byteSize)}{" "}
                              {t("review.bytes")}
                            </span>
                          </NextLink>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section
        aria-label={t("review.journeysTitle")}
        className="space-y-4"
        data-testid="claim-journeys"
      >
        <h2 className="text-lg font-semibold">{t("review.journeysTitle")}</h2>
        {details.journeys.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("review.noJourneys")}
          </p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-card px-4 text-sm">
            {details.journeys.map((journey) => (
              <li
                key={journey.participantId}
                className="space-y-1 py-3"
                data-destination={journey.destination}
                data-distance-km={journey.erasmusDistanceKm}
                data-origin={journey.origin}
                data-participant-id={journey.participantId}
                data-trip-type={journey.tripType}
                data-testid="claim-journey"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-medium wrap-anywhere">
                    {journey.participantName}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {journey.tripType === "round-trip"
                      ? t("workspace.journey.roundTrip")
                      : t("workspace.journey.oneWay")}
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
              </li>
            ))}
          </ul>
        )}
      </section>
    </article>
  );
}
