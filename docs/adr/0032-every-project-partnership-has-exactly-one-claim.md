---
status: accepted
supersedes:
  - "0006, Claim cardinality only"
  - "0027, Claim cardinality only"
---

# Every Project Partnership has exactly one Claim

A Claim is one Partner's request for reimbursement within one Project, so it shares the scope of
exactly one Project Partnership. Both cardinalities that circulate describe the same thing from
different sides: the domain says the Partnership always has one Claim, and the persistence creates
that Claim row on the Partner's first save, so between the Partnership's creation and that save no
row exists yet.

## Decision

- The domain cardinality is one-to-one. A Project Partnership has exactly one Claim, never two, and
  a Project has one Claim per Partner.
- The Claim stays one aggregate: Travel Cost Entries, Proof Documents, Cost Allocations, the Payout
  Account selection, the amount and the history belong to it, and it moves through the lifecycle
  regardless of who created the row or when.
- The missing row before the first save is a persistence detail, not a domain state. Readers treat
  "no Claim row yet" the same as "a Claim in preparation", because both mean the Partner has not
  started the settlement.
- No eager insertion at Partnership creation is required. The unique Partnership key already
  guarantees the upper bound, and creating empty aggregates early would only move the same
  distinction into a status.

## Consequences

- Behaviour documentation states "exactly one Claim per Project Partnership".
- Procedures and reads keep tolerating an absent Claim, as they do today; nothing in the interface
  offers "create a Claim" as a user-visible act, because it is not one.
- The Clickdummy's `Partner Organisation → Claim: Zero or one` describes the persistence window, not
  the domain. Its `Project → Partner Organisation` and `Project → Claim` one-to-many statements
  stand.

