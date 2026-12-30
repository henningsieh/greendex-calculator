import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { renderWithMessages as render } from "@/__tests__/render-with-messages";
import { ClaimFacts } from "@/features/claims/components/spa/claim-facts";
import type { Outputs } from "@/lib/orpc/router";

type Details = Outputs["claims"]["getReviewDetails"];
type Claim = NonNullable<Outputs["claims"]["getDraft"]>;

const partnershipId = "partnership-one";
const claim: Claim = {
  id: "claim-one",
  partnershipId,
  reimbursementAmountEur: "160.00",
  status: "submitted",
};
const details: Details = {
  projectId: "project-one",
  projectName: "Forest Workshop",
  organizationName: "Partner Organization",
  hostingOrganizationName: "Hosting Organization",
  payoutAccount: {
    accountHolder: "Partner Organization",
    iban: "DE89370400440532013000",
    bic: "COBADEFFXXX",
  },
  entries: [
    {
      id: "entry-percentage",
      transportProfile: "train",
      amountEur: "120.00",
      allocationMethod: "percentage",
      allocations: [
        {
          participantId: "participant-one",
          participantName: "Robin",
          percentage: "50.00",
          amountEur: "60.00",
        },
        {
          participantId: "participant-two",
          participantName: "Alex",
          percentage: "50.00",
          amountEur: "60.00",
        },
      ],
      documents: [
        {
          id: "document-one",
          originalFileName: "long-receipt-name.pdf",
          mediaType: "application/pdf",
          byteSize: 2048,
        },
      ],
    },
    {
      id: "entry-equal",
      transportProfile: "bus",
      amountEur: "40.00",
      allocationMethod: "equal",
      allocations: [
        {
          participantId: "participant-one",
          participantName: "Robin",
          percentage: null,
          amountEur: "20.00",
        },
      ],
      documents: [],
    },
  ],
  journeys: [
    {
      participantId: "participant-one",
      participantName: "Robin",
      origin: "Berlin",
      destination: "Paris",
      tripType: "round-trip",
      erasmusDistanceKm: "1050.50",
    },
  ],
  reimbursementAmountEur: "160.00",
};

describe("Claim facts", () => {
  it("renders read-only identity, payout, cost, document and journey facts", () => {
    render(
      <ClaimFacts
        claim={claim}
        details={details}
        partnershipId={partnershipId}
      />,
    );

    expect(screen.getByTestId("claim-document")).toHaveAttribute(
      "data-partnership-id",
      partnershipId,
    );
    expect(screen.getByRole("heading", { level: 1 })).toHaveAccessibleName(
      details.projectName,
    );
    expect(screen.getByTestId("claim-partner")).toBeInTheDocument();
    expect(screen.getByTestId("claim-hosting")).toBeInTheDocument();
    expect(screen.getByTestId("claim-status-badge")).toHaveAttribute(
      "data-status",
      "submitted",
    );
    expect(screen.getByTestId("claim-amount")).toHaveAttribute(
      "data-amount",
      "160.00",
    );
    expect(
      document.querySelector('[data-message="review.estimatedReimbursement"]'),
    ).not.toBeNull();

    const payout = screen.getByTestId("claim-payout");
    expect(payout).toHaveAttribute("data-state", "present");
    expect(screen.getByTestId("claim-payout-holder")).toBeInTheDocument();
    expect(screen.getByTestId("claim-payout-iban")).toHaveAttribute(
      "data-iban",
      details.payoutAccount?.iban,
    );
    expect(screen.getByTestId("claim-payout-bic")).toHaveAttribute(
      "data-bic",
      details.payoutAccount?.bic,
    );

    const entries = screen.getAllByTestId("claim-cost-entry");
    expect(entries).toHaveLength(2);
    expect(entries[0]).toHaveAttribute("data-transport-profile", "train");
    expect(entries[0]).toHaveAttribute("data-amount-eur", "120.00");
    expect(entries[0]).toHaveAttribute("data-allocation-method", "percentage");
    const allocations = within(entries[0]!).getAllByTestId("claim-allocation");
    expect(allocations).toHaveLength(2);
    expect(allocations[0]).toHaveAttribute(
      "data-participant-id",
      "participant-one",
    );
    expect(allocations[0]).toHaveAttribute("data-percentage", "50.00");
    expect(allocations[0]).toHaveAttribute("data-amount-eur", "60.00");
    expect(entries[1]).toHaveAttribute("data-allocation-method", "equal");

    const documentLink = screen.getByTestId("claim-proof-document");
    expect(documentLink).toHaveAttribute(
      "href",
      `/api/proof-documents?partnershipId=${partnershipId}&documentId=document-one`,
    );
    expect(documentLink).toHaveAttribute("download");
    expect(documentLink).toHaveAttribute("data-document-id", "document-one");
    expect(documentLink).toHaveAttribute("data-byte-size", "2048");
    expect(documentLink).toHaveAccessibleName(/long-receipt-name\.pdf/);

    const journey = screen.getByTestId("claim-journey");
    expect(journey).toHaveAttribute("data-origin", "Berlin");
    expect(journey).toHaveAttribute("data-destination", "Paris");
    expect(journey).toHaveAttribute("data-trip-type", "round-trip");
    expect(journey).toHaveAttribute("data-distance-km", "1050.50");
  });

  it("renders empty costs, journeys and payout states", () => {
    render(
      <ClaimFacts
        claim={claim}
        details={{
          ...details,
          entries: [],
          journeys: [],
          payoutAccount: null,
        }}
        partnershipId={partnershipId}
      />,
    );

    expect(screen.getByTestId("claim-payout")).toHaveAttribute(
      "data-state",
      "empty",
    );
    expect(screen.queryByTestId("claim-payout-account")).toBeNull();
    expect(screen.queryAllByTestId("claim-cost-entry")).toHaveLength(0);
    expect(screen.queryAllByTestId("claim-journey")).toHaveLength(0);
    expect(screen.queryByTestId("claim-proof-document")).toBeNull();
  });

  it.each([
    ["submitted", "review.estimatedReimbursement"],
    ["approved", "review.approvedAmount"],
    ["paid", "review.approvedAmount"],
    ["rejected", "review.lastSubmittedAmount"],
    ["correction_requested", "review.lastSubmittedAmount"],
    ["in_preparation", "review.estimatedReimbursement"],
  ] as const)(
    "presents the %s amount label from the review messages",
    (status, labelKey) => {
      const { container } = render(
        <ClaimFacts
          claim={{
            ...claim,
            status,
            reimbursementAmountEur: null,
          }}
          details={details}
          partnershipId={partnershipId}
        />,
      );

      expect(screen.getByTestId("claim-amount")).toHaveAttribute(
        "data-amount",
        "160.00",
      );
      expect(
        container.querySelector(`[data-message="${labelKey}"]`),
      ).not.toBeNull();
      expect(container.querySelector('[data-message*="summary."]')).toBeNull();
    },
  );

  it("renders details with a null draft as an in-preparation review fact", () => {
    render(
      <ClaimFacts claim={null} details={details} partnershipId={partnershipId} />,
    );

    expect(screen.getByTestId("claim-status-badge")).toHaveAttribute(
      "data-status",
      "in_preparation",
    );
    expect(screen.getByTestId("claim-amount")).toHaveAttribute(
      "data-amount",
      "160.00",
    );
  });
});
