import type { InferRouterInputs } from "@orpc/server";
import type { z } from "zod";

import type {
  PayoutAccountCreateSchema,
  ClaimQueueInputSchema,
  ClaimQueueRowSchema,
} from "@/features/claims/validation-schemas";
import type { Router } from "@/lib/orpc/router";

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
