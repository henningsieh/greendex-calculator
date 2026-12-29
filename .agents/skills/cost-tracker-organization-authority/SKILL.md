---
name: cost-tracker-organization-authority
description: Use when changing or checking Cost Tracker Membership actions, staff invitation grants, or combined Organization roles in /app.
---

# Organization authority

Run from the repo root:

```sh
pnpm --dir apps/cost-tracker exec vitest run src/features/organizations/organization-authority.unit.test.ts
```

Only Owners can edit or remove Owners or grant Owner. Admins can manage
non-Owners and invite Admins. Other Memberships cannot manage members or
invite staff. Combining roles must not elevate an Admin to Owner.

The test calls the real policies in `apps/cost-tracker/src/features/organizations/`:

- `membership-actions.ts`: `membershipActions` controls edit, removal and the
  available role choices for editable targets.
- `staff-invitation-policy.ts`: `staffInvitationGrantRoles` and
  `canManageStaffInvitations` control grants and access.

It checks all 64 nonempty ordered lists of four distinct roles without
repetition and all 4,096 actor–target pairs. It does not check malformed
input, last-Owner safeguards, session scope, persistence or server enforcement.
Keep the procedure and integration tests for those boundaries.

On failure, read the actor and target in the assertion. Compare the result
with the intended authority before changing the expectation. In a disposable
copy, treat `participant,admin,coordinator` as an Owner in both policies.
Both tests must fail. Discard the copy and rerun against the original.

Last checked against `c2034b71bac7ea40a0b284a6fb90bb164054cd9d`, including
`packages/auth/src/permissions.ts` and `packages/auth/src/organization-roles.ts`.
After a role change, recheck the policy, enumeration and negative control
before updating this revision.
