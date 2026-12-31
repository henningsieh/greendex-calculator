import { claimStatusEnum } from "@greendex/database/schema";
import { describe, expect, expectTypeOf, it } from "vitest";

import type { ClaimStatus } from "@/features/claims/types";

import { evaluateClaimTransition } from "./claim-lifecycle";

type ClaimAction = Parameters<typeof evaluateClaimTransition>[1];
type ClaimGuard = keyof Parameters<typeof evaluateClaimTransition>[2];

const states = [null, ...claimStatusEnum.enumValues];
const actions = [
  "create",
  "submit",
  "resubmit",
  "requestCorrection",
  "approve",
  "reject",
  "reopen",
  "markPaid",
  "correctPayment",
] as const;
expectTypeOf<(typeof actions)[number]>().toEqualTypeOf<ClaimAction>();

const factValues = [undefined, false, true];
const factCombinations = factValues.flatMap((payoutAccount) =>
  factValues.flatMap((submissionReady) =>
    factValues.flatMap((reason) =>
      factValues.map((fullPayment) => ({
        payoutAccount,
        submissionReady,
        reason,
        fullPayment,
      })),
    ),
  ),
);

function moved(state: ClaimStatus) {
  return { kind: "transition" as const, state };
}

function refused(reason: ClaimGuard | "invalidState") {
  return { kind: "refused" as const, reason };
}

describe("Claim transitions", () => {
  it.each(factCombinations)(
    "checks every state and action (payoutAccount: $payoutAccount, submissionReady: $submissionReady, reason: $reason, fullPayment: $fullPayment)",
    ({ payoutAccount, submissionReady, reason, fullPayment }) => {
      const facts = {
        ...(payoutAccount === undefined ? {} : { payoutAccount }),
        ...(submissionReady === undefined ? {} : { submissionReady }),
        ...(reason === undefined ? {} : { reason }),
        ...(fullPayment === undefined ? {} : { fullPayment }),
      } satisfies Partial<Record<ClaimGuard, boolean>>;

      const expectedByState = new Map<
        ClaimStatus | null,
        Partial<Record<ClaimAction, ReturnType<typeof evaluateClaimTransition>>>
      >([
        [
          null,
          {
            create: payoutAccount
              ? moved("in_preparation")
              : refused("payoutAccount"),
          },
        ],
        [
          "in_preparation",
          {
            submit: submissionReady
              ? moved("submitted")
              : refused("submissionReady"),
          },
        ],
        [
          "correction_requested",
          {
            resubmit: submissionReady
              ? moved("submitted")
              : refused("submissionReady"),
          },
        ],
        [
          "submitted",
          {
            requestCorrection: reason
              ? moved("correction_requested")
              : refused("reason"),
            approve: moved("approved"),
            reject: reason ? moved("rejected") : refused("reason"),
          },
        ],
        [
          "approved",
          { markPaid: fullPayment ? moved("paid") : refused("fullPayment") },
        ],
        ["rejected", { reopen: moved("submitted") }],
        [
          "paid",
          { correctPayment: reason ? moved("approved") : refused("reason") },
        ],
      ]);

      for (const state of states) {
        const outcomes = expectedByState.get(state);
        for (const action of actions) {
          expect(
            evaluateClaimTransition(state, action, facts),
            `${action} from ${state}`,
          ).toEqual(outcomes?.[action] ?? refused("invalidState"));
        }
      }
    },
  );
});
