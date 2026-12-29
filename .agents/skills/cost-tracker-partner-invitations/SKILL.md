---
name: cost-tracker-partner-invitations
description: Use when changing or checking Cost Tracker Partner setup invitation status, selection, or close and dismissal behavior in /app.
---

# Partner setup invitations

Run from the repo root without a server:

```sh
pnpm --dir apps/cost-tracker exec vitest run src/features/partnerships/components/spa/{invitation-status,partners-invitation-interaction}.unit.test.ts
```

The checks call the production functions in
`apps/cost-tracker/src/features/partnerships/components/spa/`:

- `invitationStatus` drives the Partners inbox filter, the Project Partners
  list, and the invitation detail panel. Check all eight combinations of
  enabled, consumed (timestamp or null), and expired. Closed takes precedence
  over used, then expired, then open.
- `evaluatePartnersInvitationInteraction` drives the Partners panel provider.
  Check all eight pairs of phase (idle or selected) and event (select invitation,
  close panel, invitation closed, or leave scope). Selection preserves revision.
  Generic close in either phase, or leaving scope or completing the current
  selection while selected, advances revision and returns idle with no selection
  fields. Completion and leaving scope while idle are invalid events.
- Replace the selection with a different invitation, the same invitation in the
  same Organization, and the same invitation ID in another Organization. In
  each case use a fresh symbol; completion with the prior symbol is stale and
  completion with the new symbol clears the selection. After cleanup, a late
  completion is invalid.

This verifies the status and panel decisions, not the browser rendering, focus
and route remounts, or server expiry, permissions and persistence. Keep browser
and Partner setup link procedure coverage for those boundaries.

If a case fails, compare its input with the rule before changing the expectation.
In a disposable copy, try one fault at a time: let used take precedence over
closed, accept any completion while selected, or fail to advance the revision on
cleanup. Each fault must fail its matching check. Rerun on the original.

Last checked against product revision `8edb316783eaf2b7e20fb58d3fddc116963fdf8a`.
After changes to status flags, panel events, selection identity, or cleanup,
recheck the bounds and negative controls before updating the revision.
