---
name: cost-tracker-partnership-scope
description: Use when changing or checking Partner-side participant entry, Project Partnership scoping, or refusal codes from evaluateProjectScopeAccess.
---

# Project Partnership scope

Run from the repo root:

```sh
pnpm --dir packages/auth exec vitest run src/project-authorization.test.ts
```

The matrix calls the real `evaluateProjectScopeAccess`. The policy requires a
matching active Partner Organization, Membership, and permission. Owners and
Admins do not need a Group Organizer assignment. The scope and Partner decision
tables assert the full decision, including the refusal when several facts are
missing. Check these expectations against [ADR-0004][assignment],
[ADR-0014][policy], and [ADR-0015][participation] before changing them.

The matrix covers 544 synthetic cases: four active scopes (absent, Hosting,
Partner, unrelated), a known or absent Partner, 17 Membership values, two
assignment values, and two permission values. The Memberships cover all 15
nonempty subsets of the four known roles in one order each, plus null and empty.
The Partner fixture is separate from the active Organization and Membership.

The flags vary independently of the stored roles. They do not prove which roles
Better Auth grants permission to. Keep the adjacent real role-grant assertions
for that boundary. The matrix does not cover every role ordering, malformed
roles, missing host IDs, procedure enforcement, or persisted facts.

## Check that the assertions detect a wrong decision

Use a disposable copy of the evaluator and test, never a running app. In the
copy, recognize Owner only at the start of the role string. The matrix must
fail for a permission-granted Membership with Owner later in the string and
no assignment. Undo the change, then change the unrelated Organization
refusal to `MISSING_ACTIVE_ORGANIZATION`. The exact refusal checks must fail.
Restore the copy and confirm all checks pass.

Last checked against `80b42a6cf3df4532961bfd07c1ac812185ff6a75`.

[assignment]: ../../../docs/adr/0004-scope-project-coordination-through-assignments.md
[policy]: ../../../docs/adr/0014-declare-permissions-once-and-evaluate-them-on-the-server.md
[participation]: ../../../docs/adr/0015-model-membership-and-participation-as-separate-relations.md
