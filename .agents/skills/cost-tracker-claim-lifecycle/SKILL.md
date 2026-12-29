---
name: cost-tracker-claim-lifecycle
description: Use when changing or checking Cost Tracker Claim transitions, guard facts, or Claim status rows in /app.
---

# Claim lifecycle

Run from the repo root without a server:

```sh
pnpm --dir apps/cost-tracker exec vitest run \
  src/features/claims/claim-transition.unit.test.ts \
  src/features/claims/components/spa/claim-status-row.unit.test.tsx
```

- `evaluateClaimTransition`: check the six Claim statuses plus no Claim,
  all nine actions, and the 81 combinations of four guard facts. Each fact
  can be omitted, false, or true. Check the exact destination or refusal
  reason. Wrong source states take precedence over guard facts. Only a
  true action-specific fact satisfies a guard. Approval and reopening a
  rejected Claim need no fact.
- `ClaimStatusRow`: render the SPA component with no Claim and all six Claim
  statuses. Check the exposed status without matching display copy. No Claim
  appears as `in_preparation`.

These checks do not prove how procedures derive facts, enforce permissions,
persist transitions, or handle concurrent updates. Keep the Claim procedure
and browser coverage for those boundaries.

If a transition case fails, compare its input with the
[Claim workflow](../../../apps/cost-tracker/docs/claim-workflow.md) before
changing the expectation. In a disposable copy, try one fault at a time:
allow `markPaid` from wrong states, ignore the `correctPayment` reason, or let
an unrelated true fact satisfy a guard. Each fault must fail its matching
check. Rerun on the original.

Last checked against product revision `d7d76d04b4942b26de0862a0f5bc1d6cb0460445`.
Recheck the bounds and negative controls after changing states, actions, or
guard facts.
