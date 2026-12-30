"use client";

import { useTranslations } from "@greendex/i18n/client";

import {
  ClaimAmountFact,
  ClaimCostList,
  ClaimJourneyFacts,
  ClaimPartyFacts,
  type ClaimCostEntryFact,
} from "@/features/claims/components/spa/claim-readonly";
import { ClaimStatusBadge } from "@/features/claims/components/spa/claim-status-badge";
import { PayoutAccountDetails } from "@/features/claims/components/spa/payout-account-display";
import type { Outputs } from "@/lib/orpc/router";

type Details = Outputs["claims"]["getReviewDetails"];
type Claim = NonNullable<Outputs["claims"]["getDraft"]>;

function amountLabelKey(status: Claim["status"] | undefined) {
  if (status === "approved" || status === "paid") return "review.approvedAmount";
  if (status === "submitted") return "review.estimatedReimbursement";
  if (status === "correction_requested" || status === "rejected")
    return "review.lastSubmittedAmount";
  return "review.estimatedReimbursement";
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
  const amount = claim?.reimbursementAmountEur ?? details.reimbursementAmountEur;
  const Heading = headingLevel === 1 ? "h1" : "h2";
  const costEntries: ClaimCostEntryFact[] = details.entries.map((entry) => ({
    id: entry.id,
    transportProfile: entry.transportProfile,
    amountEur: entry.amountEur,
    allocationMethod: entry.allocationMethod,
    allocations: entry.allocations.map((allocation) => ({
      participantId: allocation.participantId,
      participantName: allocation.participantName,
      percentage: allocation.percentage,
      amountEur: allocation.amountEur,
    })),
    documents: entry.documents.map((document) => ({
      id: document.id,
      originalFileName: document.originalFileName,
      mediaType: document.mediaType,
      byteSize: document.byteSize,
    })),
  }));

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
          <ClaimPartyFacts
            hostingName={details.hostingOrganizationName}
            hostingTestId="claim-hosting"
            partnerName={details.organizationName}
            partnerTestId="claim-partner"
          />
          <ClaimAmountFact
            amount={amount}
            label={t(amountLabelKey(claim?.status))}
            labelMessage={amountLabelKey(claim?.status)}
            testId="claim-amount"
          />
        </dl>
        <section
          aria-label={t("review.payoutTitle")}
          className="rounded-xl border border-border bg-card p-4"
          data-state={details.payoutAccount ? "present" : "empty"}
          data-testid="claim-payout"
        >
          <h2 className="text-sm font-semibold">{t("review.payoutTitle")}</h2>
          {details.payoutAccount ? (
            <div className="mt-3">
              <PayoutAccountDetails
                account={details.payoutAccount}
                testId="claim-payout-account"
                testIds={{
                  holder: "claim-payout-holder",
                  iban: "claim-payout-iban",
                  bic: "claim-payout-bic",
                }}
              />
            </div>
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
          <ClaimCostList entries={costEntries} partnershipId={partnershipId} />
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
                <ClaimJourneyFacts
                  journey={{
                    participantName: journey.participantName,
                    origin: journey.origin,
                    destination: journey.destination,
                    tripType: journey.tripType,
                    erasmusDistanceKm: journey.erasmusDistanceKm,
                  }}
                />
              </li>
            ))}
          </ul>
        )}
      </section>
    </article>
  );
}
