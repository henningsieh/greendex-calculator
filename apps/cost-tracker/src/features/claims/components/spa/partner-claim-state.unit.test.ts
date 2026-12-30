import { describe, expect, it } from "vitest";

import { claimChecklistKeys } from "@/features/claims/claim-submission-policy";
import {
  claimChecklistAnchor,
  costIssueField,
  enteredShareTotal,
  journeyIssueField,
  partnerClaimAmount,
  partnerClaimAmountLabel,
  partnerClaimViewState,
  partnerSubmissionReady,
  payoutIssueField,
  proofDocumentDownloadHref,
} from "@/features/claims/components/spa/partner-claim-state";
import type {
  ClaimStatus,
  PartnerClaim,
  PartnerClaimPreview,
} from "@/features/claims/types";

function draft(status: ClaimStatus | null, amount = "120.00"): PartnerClaim {
  return status
    ? {
        id: "claim",
        partnershipId: "partnership",
        status,
        reimbursementAmountEur: amount,
      }
    : null;
}

function preview({
  failedKey,
  amount = "120.00",
}: {
  failedKey?: (typeof claimChecklistKeys)[number];
  amount?: string | null;
} = {}): NonNullable<PartnerClaimPreview> {
  return {
    items: claimChecklistKeys.map((key) => ({
      key,
      passed: key !== failedKey,
      gaps: [],
    })),
    calculatedReimbursementEur: amount ?? null,
  };
}

describe("Partner Claim view state", () => {
  it.each([null, "in_preparation", "correction_requested"] as const)(
    "allows the correct pre-submission and correction writes for %s",
    (status) => {
      const state = partnerClaimViewState(status, false);
      expect(state.editable).toBe(true);
      expect(state.canSaveDraft).toBe(true);
      expect(state.canAddJourney).toBe(true);
      expect(state.locked).toBe(false);
      expect(state.canEditJourney).toBe(status !== null);
      expect(state.canEditClaimData).toBe(status !== null);
    },
  );

  it.each(["submitted", "approved", "rejected", "paid"] as const)(
    "keeps %s read-only",
    (status) => {
      const state = partnerClaimViewState(status, false);
      expect(state).toMatchObject({
        editable: false,
        locked: true,
        canSaveDraft: false,
        canAddJourney: false,
        canEditJourney: false,
        canEditClaimData: false,
      });
    },
  );

  it.each([
    null,
    "in_preparation",
    "correction_requested",
    "submitted",
    "approved",
    "rejected",
    "paid",
  ] as const)(
    "disables every write for an archived Project with status %s",
    (status) => {
      expect(partnerClaimViewState(status, true)).toMatchObject({
        editable: false,
        canSaveDraft: false,
        canAddJourney: false,
        canEditJourney: false,
        canEditClaimData: false,
      });
    },
  );

  it("disables every write when the caller is not an authorized coordinator", () => {
    expect(partnerClaimViewState("in_preparation", false, false)).toMatchObject({
      editable: false,
      canSaveDraft: false,
      canAddJourney: false,
      canEditJourney: false,
      canEditClaimData: false,
    });
  });
});

describe("submission preview derivation", () => {
  it("requires a lifecycle action, every checklist item and an amount", () => {
    expect(partnerSubmissionReady(draft("in_preparation"), preview())).toBe(true);
    expect(partnerSubmissionReady(draft("correction_requested"), preview())).toBe(
      true,
    );
    expect(partnerSubmissionReady(draft(null), preview())).toBe(false);
    expect(partnerSubmissionReady(draft("submitted"), preview())).toBe(false);
    expect(
      partnerSubmissionReady(
        draft("in_preparation"),
        preview({ failedKey: "proofDocuments" }),
      ),
    ).toBe(false);
    expect(
      partnerSubmissionReady(draft("in_preparation"), preview({ amount: null })),
    ).toBe(false);
    expect(partnerSubmissionReady(draft("in_preparation"), null)).toBe(false);
  });

  it("uses preview amounts only before initial submission", () => {
    expect(partnerClaimAmount(draft(null), preview({ amount: "99.50" }))).toBe(
      "99.50",
    );
    expect(
      partnerClaimAmount(
        draft("in_preparation", "120.00"),
        preview({ amount: "99.50" }),
      ),
    ).toBe("99.50");
    expect(
      partnerClaimAmount(
        draft("correction_requested", "120.00"),
        preview({ amount: "99.50" }),
      ),
    ).toBe("120.00");
    expect(partnerClaimAmount(draft("submitted", "120.00"), null)).toBe("120.00");
    expect(partnerClaimAmountLabel("paid")).toBe(
      "workspace.summary.approvedAmount",
    );
    expect(partnerClaimAmountLabel("correction_requested")).toBe(
      "workspace.summary.lastSubmittedAmount",
    );
    expect(partnerClaimAmountLabel(null)).toBe(
      "workspace.summary.estimatedAmount",
    );
  });

  it("links checklist gaps to existing workspace sections", () => {
    expect(claimChecklistAnchor(["payoutAccount"])).toBe("claim-payout");
    expect(claimChecklistAnchor(["entries"])).toBe("claim-costs");
    expect(claimChecklistAnchor(["entries", "cost", "allocations"])).toBe(
      "cost-cost",
    );
    expect(claimChecklistAnchor(["entries", "cost", "proofDocuments"])).toBe(
      "proof-cost",
    );
    expect(claimChecklistAnchor(["participations", "person", "journey"])).toBe(
      "journey-gap-person",
    );
    expect(claimChecklistAnchor(["participations", "person"])).toBe(
      "claim-participants",
    );
    expect(claimChecklistAnchor(["fundingRules"])).toBe("claim-journeys");
  });
});

describe("form issue mapping", () => {
  it("maps only known payout and journey fields", () => {
    expect(payoutIssueField(["iban"])).toBe("iban");
    expect(payoutIssueField(["accountHolder", "nested"])).toBeNull();
    expect(payoutIssueField(["partnershipId"])).toBeNull();
    expect(journeyIssueField(["erasmusDistanceKm"])).toBe("erasmusDistanceKm");
    expect(journeyIssueField(["origin"])).toBe("origin");
    expect(journeyIssueField(["entries", "id"])).toBeNull();
  });

  it("maps global, row and share Cost Allocation issues safely", () => {
    expect(costIssueField(["amountEur"], 2)).toBe("amountEur");
    expect(costIssueField(["allocations"], 2)).toBe("allocations");
    expect(costIssueField(["allocations", 1], 2)).toBe("allocations.1");
    expect(costIssueField(["allocations", 1, "percentage"], 2)).toBe(
      "allocations.1.percentage",
    );
    expect(costIssueField(["allocations", 2, "amountEur"], 2)).toBeNull();
    expect(costIssueField(["allocations", -1], 2)).toBeNull();
    expect(costIssueField(["allocations", 0, "unknown"], 2)).toBeNull();
    expect(costIssueField(["entries", 0], 2)).toBeNull();
  });

  it("keeps exact display totals in integer units", () => {
    expect(enteredShareTotal(["0.01", "0.02"], "amount")).toBe("0.03");
    expect(enteredShareTotal(["1.01", "2.04"], "amount")).toBe("3.05");
    expect(enteredShareTotal(["33.333333", "66.666667"], "percentage")).toBe(
      "100.000000",
    );
    expect(enteredShareTotal(["invalid", "1"], "amount")).toBe("1.00");
  });

  it("scopes Proof Document download targets to the Partnership", () => {
    expect(proofDocumentDownloadHref("partnership/one", "document?two")).toEqual({
      pathname: "/api/proof-documents",
      query: { partnershipId: "partnership/one", documentId: "document?two" },
    });
  });
});
