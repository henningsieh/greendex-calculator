import type { InferRouterInputs } from "@orpc/server";
import type { z } from "zod";

import type {
  PayoutAccountCreateSchema,
  ClaimQueueInputSchema,
  ClaimQueueRowSchema,
  CostSaveInputSchema,
} from "@/features/claims/validation-schemas";
import type { ParticipantJourneyValues } from "@/features/participations/types";
import type { Outputs, Router } from "@/lib/orpc/router";

type ClaimInputs = InferRouterInputs<Router>["claims"];

// The panel gathers optional fields before the selected action validates them.
export type ClaimDecisionInput = ClaimInputs["approve"] &
  Partial<Pick<ClaimInputs["requestCorrection"], "reason">> &
  Partial<Pick<ClaimInputs["markPaid"], "amountEur">>;

export type {
  ClaimStatus,
  ClaimPanelAction,
  ClaimReviewDecision,
  claimSubmissionAction,
} from "@/features/claims/claim-lifecycle";

export type {
  PaymentEvent,
  PaymentInteraction,
} from "@/features/claims/payment-interaction";

export type PayoutAccountCreateValues = z.infer<typeof PayoutAccountCreateSchema>;
export type ClaimCostSaveValues = z.input<typeof CostSaveInputSchema>;
export type ClaimJourneyValues = ParticipantJourneyValues;

export type PartnerClaim = Outputs["claims"]["getDraft"];
export type PartnerClaimPayout = Outputs["claims"]["listPayoutAccounts"];
export type PartnerClaimPeople = Outputs["participations"]["listForClaim"];
export type ClaimRelevantParticipation =
  PartnerClaimPeople["participations"][number];
export type ClaimJourney = Outputs["journeys"]["list"][number];
export type ClaimCost = Outputs["costs"]["list"]["entries"][number];
export type ClaimProofDocument = Outputs["documents"]["list"][number];
export type PartnerClaimPreview = Outputs["claims"]["previewSubmission"];
export type PartnerClaimHistory = Outputs["claims"]["getHistory"];

export type ClaimQueueInput = z.infer<typeof ClaimQueueInputSchema>;

export type ClaimQueueRow = z.infer<typeof ClaimQueueRowSchema>;

export type {
  ClaimQueuePageSize,
  ClaimQueueSort,
} from "@/features/claims/validation-schemas";

export type {
  ClaimQueueQueryState,
  ClaimQueueState,
} from "@/features/claims/queue-query-options";

export type { ClaimLockCoverage } from "@/features/claims/procedures/claim-locks";

export type { ClaimQueueCursor } from "@/features/claims/queue-cursor.server";
