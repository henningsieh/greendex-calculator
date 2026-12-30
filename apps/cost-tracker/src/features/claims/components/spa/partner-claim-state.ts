import type { Path } from "react-hook-form";

import {
  canPartnerEditClaim,
  claimSubmissionAction,
} from "@/features/claims/claim-lifecycle";
import { canSubmitClaim } from "@/features/claims/claim-submission-policy";
import type {
  ClaimCostSaveValues,
  ClaimStatus,
  PartnerClaim,
  PartnerClaimPreview,
} from "@/features/claims/types";

export function partnerClaimViewState(
  status: ClaimStatus | null | undefined,
  archived: boolean,
  authorized = true,
) {
  const hasClaim = status != null;
  const editable = authorized && !archived && canPartnerEditClaim(status);
  return {
    hasClaim,
    editable,
    locked: hasClaim && !canPartnerEditClaim(status),
    canSaveDraft: editable,
    canAddJourney: editable,
    canEditJourney: editable && hasClaim,
    canEditClaimData: editable && hasClaim,
  } as const;
}

export function partnerClaimAmount(
  draft: PartnerClaim,
  preview: PartnerClaimPreview,
) {
  if (!draft || draft.status === "in_preparation")
    return preview?.calculatedReimbursementEur ?? null;
  return draft.reimbursementAmountEur;
}

export function partnerClaimAmountLabel(status: ClaimStatus | null) {
  if (status === "approved" || status === "paid")
    return "workspace.summary.approvedAmount" as const;
  if (status === "correction_requested" || status === "rejected")
    return "workspace.summary.lastSubmittedAmount" as const;
  return "workspace.summary.estimatedAmount" as const;
}

export function partnerSubmissionReady(
  draft: PartnerClaim,
  preview: PartnerClaimPreview,
) {
  return Boolean(
    preview &&
    canSubmitClaim(claimSubmissionAction(draft?.status ?? null), preview),
  );
}

export function proofDocumentDownloadHref(
  partnershipId: string,
  documentId: string,
) {
  return {
    pathname: "/api/proof-documents",
    query: { partnershipId, documentId },
  } as const;
}

export function claimChecklistAnchor(path: readonly (string | number)[]) {
  const [root, id, detail] = path;
  if (root === "payoutAccount") return "claim-payout";
  if (root === "entries")
    return id
      ? `${detail === "proofDocuments" ? "proof" : "cost"}-${id}`
      : "claim-costs";
  if (root === "participations") {
    if (detail === "journey")
      return `${path.length === 3 ? "journey-gap" : "journey"}-${id}`;
    return detail === "fundingBand" ? `journey-${id}` : "claim-participants";
  }
  if (root === "journeys" || root === "fundingRules") return "claim-journeys";
  if (root === "proofDocuments") return "claim-proofs";
  return "claim-costs";
}

export function payoutIssueField(path: readonly (string | number)[]) {
  if (path.length !== 1) return null;
  const [field] = path;
  return field === "accountHolder" || field === "iban" || field === "bic"
    ? field
    : null;
}

export function journeyIssueField(path: readonly (string | number)[]) {
  if (path.length !== 1) return null;
  const [field] = path;
  return field === "projectParticipantId" ||
    field === "origin" ||
    field === "destination" ||
    field === "tripType" ||
    field === "erasmusDistanceKm"
    ? field
    : null;
}

export function costIssueField(
  path: readonly (string | number)[],
  allocationCount: number,
): Path<ClaimCostSaveValues> | null {
  const [root, index, detail] = path;
  if (
    path.length === 1 &&
    (root === "amountEur" ||
      root === "transportProfile" ||
      root === "allocationMethod" ||
      root === "allocations")
  )
    return root;
  if (
    root !== "allocations" ||
    typeof index !== "number" ||
    index < 0 ||
    index >= allocationCount
  )
    return null;
  if (path.length === 2) return `allocations.${index}`;
  if (
    path.length === 3 &&
    (detail === "percentage" ||
      detail === "amountEur" ||
      detail === "projectParticipantId")
  )
    return `allocations.${index}.${detail}`;
  return null;
}

export function enteredShareTotal(
  values: readonly string[],
  method: "percentage" | "amount",
) {
  const precision = method === "percentage" ? 6 : 2;
  const units = values.reduce((sum, value) => {
    if (!/^\d+(?:\.\d+)?$/.test(value)) return sum;
    const [whole, fraction = ""] = value.split(".");
    return (
      sum +
      BigInt(whole) * BigInt(10) ** BigInt(precision) +
      BigInt(fraction.slice(0, precision).padEnd(precision, "0"))
    );
  }, BigInt(0));
  const divisor = BigInt(10) ** BigInt(precision);
  return `${units / divisor}.${String(units % divisor).padStart(precision, "0")}`;
}
