---
status: accepted
supersedes:
  - "0006, Claim cardinality only"
  - "0027, Claim cardinality only"
---

# Give Every Project Partnership Exactly One Claim

A Claim is the claims of one Partner for one Project, so it shares the scope of exactly one
Project Partnership. The schema already prevents a second Claim per Partnership
(`claim.partnership_id` is `notNull()` and `unique()`), but Claims are currently inserted on the
first write rather than with the Partnership, which leaves a period in which a Partnership has
no Claim. The model therefore reads `0..1` in docs, UI branches and tests, and every reader
must handle a state that the domain does not know.

## Decision

- A Project Partnership has exactly one Claim, never zero and never two. The Claim exists from
  the moment the Project Partnership exists, in the same transaction, in status `in_preparation`.
- "No Claim" stops being a representable state: procedures, queries and UI treat the Claim of a
  Partnership as always present. An empty Claim carries no Travel Cost Entries and no amount.
- The Claim stays the aggregate that owns Travel Cost Entries, Proof Documents, Cost Allocations,
  Payout Account selection and history. Creating it eagerly changes when the aggregate is born,
  not what it owns.
- Authorized readers never create Claims; the reader-side rule stays as it is, because creation
  now belongs to Project Partnership creation.

## Consequences

- `projects.procedures` partnership creation inserts the Claim with the Partnership, and the
  "lazy Claim" helpers and their tests disappear.
- Presentation drops the absent-Claim branch, including queue and readiness projections that
  currently tolerate a missing row.
- Behavior documentation that says "at most one Claim per Project Partnership" states
  "exactly one Claim per Project Partnership" instead. Silent records of past reviews stay
  unchanged.

## Considered alternatives

- **Keep lazy creation and document `0..1`:** rejected because the extra state exists only in
  persistence, not in the domain, and every consumer pays for it.
- **Allow several Claims per Partnership:** rejected because a Claim is scoped to one Partner and
  one Project, so a second Claim for the same Partnership would describe the same thing twice.

