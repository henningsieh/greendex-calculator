---
name: cost-tracker-project-lifecycle
description: Use when changing or checking Cost Tracker Project status, archive and reopen rules, or lifecycle permissions in /app.
---

# Project lifecycle

Run from the repo root without a server:

```sh
pnpm --dir apps/cost-tracker exec vitest run src/features/projects/project-lifecycle.unit.test.ts
```

The test calls the functions in
`apps/cost-tracker/src/features/projects/project-lifecycle.ts` directly.

- `projectStatus`: an archived Project stays archived. Otherwise every Claim
  must be paid or rejected for the Project to be ready. No Claims means ready.
  A missing Claim keeps the Project open. Check both archive flags and every
  ordered list of zero, one or two Claim statuses, including null and undefined.
- `evaluateProjectTransition`: only active Projects can be archived and only
  archived Projects can reopen. Reject the wrong state before checking facts.
  Require settlement for archive and a reason for reopen. Check both actions
  in both states with each fact absent, false or true (36 combinations).
- `projectLifecycleCapabilities`: check the four permission pairs with no
  Claims or a missing Claim in both archive states. Permissions restrict
  actions but never change the displayed status.

These bounds do not prove behavior for longer lists, authorization at the
server, persistence or concurrent updates. Keep the Project procedure tests
and the browser checks for the register and workspace.

If a case fails, compare its inputs with the domain rule before changing the
expectation. In a disposable copy, try each fault separately: check only the
last Claim, refuse only explicit false facts, or ignore the reopen permission.
Each fault must fail its matching check. Rerun on the original.

Last checked against product revision `3045c3b8f11cbd29eb098b24c48d0c26e0075507`.
Recheck the bounds and negative controls after changing the Claim enum,
Project states, actions or facts.
