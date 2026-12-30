---
name: cost-tracker-organization-switch
description: Use when changing or checking Organization switching, settings submission, or delayed save feedback in the Cost Tracker ui-sdk /app SPA.
---

# Organization settings during a switch

After a switch starts, do not start a settings save or show a new save result for A.
The restriction ends at page reload or when a fresh session confirms A after rejection.
Otherwise a user could save or see feedback for the wrong Organization.

## Run from the repository root

Use the repository's installed dependencies, Bash, Java 11+, curl and sha256sum.
Set JAVA to the absolute Java executable if it is not on PATH.
The first run downloads and checks the TLA+ tools 1.7.4 jar (TLC 2.19).

```sh
bash .agents/skills/cost-tracker-organization-switch/check.sh
```

Read **every** TLC result with pstack `/statechart`. Use a scratch copy of
`OrganizationSwitch.tla` and `OrganizationSwitch.cfg`. Read the shortest path on failure.
On success, inspect the chart. The baseline has 103 distinct states, an empty queue,
both invariants intact and no deadlock. A change in count needs review, not a new threshold.

TLC checks the model. Vitest runs the real switcher and settings components with
controlled responses. Both suites must run. A setup error or a skipped check is not a pass.

## Compare the model with the code

Last confirmed: `c2034b71bac7ea40a0b284a6fb90bb164054cd9d`.
Paths below start at `apps/cost-tracker/src/features/organizations/`.
Compare changes since that commit, including local edits:

```sh
git diff c2034b71bac7ea40a0b284a6fb90bb164054cd9d -- apps/cost-tracker/src/features/organizations/{organization-switch.ts,components/spa/{organization-switcher.tsx,organization-settings.tsx,use-organization-write-feedback.ts}}
```

| Model                                                                         | Source and decision                                                                                                                                                                                                                         |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| StartSwitch, RejectSwitch, SwitchResponse, FreshSession, SettleSwitch, Reload | `components/spa/organization-switcher.tsx`: `OrganizationSwitcher`, its mutation function and `switchOrganization`. Only 400, 401, 403 and 429 trigger the session check. Only confirmation of A throws. All other outcomes require reload. |
| Blocked, WaitForSwitch                                                        | `organization-switch.ts`: `isOrganizationSwitchBlocking`, `isOrganizationSwitchBlocked`, `waitForOrganizationSwitch`. Pending and success both block. Success includes a lost response.                                                     |
| Submit, SaveResponse, SaveOnlyForA                                            | `components/spa/organization-settings.tsx`: `SettingsForm` checks the live cache before `update.mutate`. Record the scope at dispatch, not at response.                                                                                     |
| PresentResult, FeedbackOnlyForA                                               | `SettingsForm` success and `components/spa/use-organization-write-feedback.ts`: `showError` and `canPresentResult`. Recheck after the wait. Record the scope at notification, not when the promise settles.                                 |

## Interpret a failure

1. Compare the first disputed step with the handler. Check the guard, the session evidence and each asynchronous boundary.
2. Replay the order in the corresponding component test. If the code permits it, report the path and harm. Do not weaken the rule.
3. If the code cannot take that step, document why. Correct the model and rerun. If only Vitest fails, inspect the code even if TLC passes.
4. For an intended change, update the mapping, model and tests together. Move both commit references only after checking the new committed code and rerunning both checks. Use `/maintain-formal-verification-skill` after missed changes.

**Negative control:** In a disposable copy, remove the success case from
`isOrganizationSwitchBlocking`. Run the command. The lost-response test must detect
that writes resume before reload. In a separate model copy, remove `"success"` from
`Blocked`. Both invariants must fail. Discard the copies and rerun the original.

## Limits

One tab, one mounted and selected form for A, one valid save and one switch to B.
Save success for A and failure share the final guard. Each synchronous check and
its immediate effect form one step. The model permits a switch between the wait
and its continuation. Check browser scheduling before calling such a path a bug.
Assume the switch mutation remains in the cache until reload. A pending request may
stay pending. A rejected network promise counts as a lost response.

This checks new dispatches and notifications, not previous messages, refreshes,
data persistence, authentication, other tabs, repeat switches or eventual progress.
