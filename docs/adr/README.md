# Architecture Decision Records

An ADR records **why** the design has its current shape, and **what was rejected**. An ADR is immutable: a decision that is reversed gets a new ADR that supersedes the old one. Never rewrite an accepted ADR to change its outcome.

Every ADR carries `status:` and an optional `supersedes:` list in its frontmatter.

## When to write one

Write an ADR when a decision is expensive to reverse, or when a later reader would reasonably ask "why is it like this?". Routine choices belong in the code, not here.

Superseding is preferred over editing. If you find an accepted ADR that is now wrong, add a new ADR; do not silently correct the old one.

## Index

| ADR                                                                                      | Title                                                                               | Status         | Supersedes    |
| ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | -------------- | ------------- |
| [0001](0001-model-project-organizations-and-participation.md)                            | Model Project Organizations and Project Participation                               | accepted       |               |
| [0002](0002-integrate-participants-with-better-auth.md)                                  | Integrate Participants with Better Auth                                             | **superseded** |               |
| [0003](0003-model-cost-submissions-and-travel-costs.md)                                  | Model Cost Submissions and Travel Costs                                             | **superseded** |               |
| [0004](0004-scope-project-coordination-through-assignments.md)                           | Scope Project Coordination Through Assignments, Not Separate Host and Partner Roles | accepted       |               |
| [0005](0005-require-authenticated-participant-onboarding.md)                             | Require Authenticated Participant Onboarding and an App-Wide Agreement              | accepted       | 0002, in part |
| [0006](0006-derive-claim-participants-through-cost-allocations.md)                       | Derive Claim Participants Through Cost Allocations                                  | accepted       | 0003          |
| [0007](0007-share-participant-journeys-and-cap-claims-by-funding-rules.md)               | Share Participant Journeys and Cap Claims by Configurable Funding Rules             | accepted       | 0003          |
| [0008](0008-return-claims-for-partner-correction.md)                                     | Return Claims for Partner Correction                                                | accepted       |               |
| [0009](0009-approve-claims-before-recording-payment.md)                                  | Approve Claims Before Recording Payment                                             | accepted       |               |
| [0010](0010-reject-and-reopen-claims.md)                                                 | Reject and Reopen Claims                                                            | accepted       |               |
| [0011](0011-complete-claim-submission-and-payment-workflow.md)                           | Complete Claim Submission and Payment Workflow                                      | accepted       |               |
| [0012](0012-ban-fallback-member-role-in-cost-tracker.md)                                 | Ban Better Auth's fallback role in Cost Tracker                                     | accepted       |               |
| [0013](0013-grant-participant-membership-through-a-server-authorized-add-member-call.md) | Grant Participant Membership Through a Server-Authorized Add Member Call            | accepted       |               |
| [0014](0014-declare-permissions-once-and-evaluate-them-on-the-server.md)                 | Share Permission and Business Rules Between Client and Server                       | accepted       |               |
| [0015](0015-model-membership-and-participation-as-separate-relations.md)                 | Model Membership and Participation as Two Separate Relations                        | accepted       |               |
| [0016](0016-split-participant-surfaces-by-scope-and-edit-only-on-a-details-page.md)      | Split the Participant Surfaces by Scope, and Edit Only on a Details Page            | superseded in part by 0031 |               |
| [0017](0017-own-the-claim-lifecycle-once.md)                                             | Own the Claim Lifecycle Once: One Lock Order, Shared Capabilities                    | accepted       |               |
| [0018](0018-derive-refusal-construction-from-the-error-catalog.md)                       | Derive Refusal Construction From the Error Catalog                                  | accepted       |               |
| [0019](0019-require-organization-country-and-synchronize-role-values.md)                  | Require Organization Country and Synchronize Role Values                            | accepted       | 0012, in part; 0004, spelling only |
| [0020](0020-shared-auth-roles-and-factory.md) | Shared Auth Roles and Factory | accepted | 0019, Calculator coordinator Project grants only; 0022 |
| [0021](0021-centralized-feature-flags.md) | Centralized Feature Flags | accepted | |
| [0022](0022-shared-auth-roles-and-factory-original.md) | Original Shared Auth Roles and Factory | **superseded by 0020** | |
| [0023](0023-keep-known-email-participant-entry-app-owned.md) | Keep Known-Email Participant Entry App-Owned | accepted | 0005, known-email delivery only |
| [0024](0024-app-owned-messages-shared-i18n-engine.md) | App-Owned Messages Behind a Shared i18n Engine | accepted | |
| [0025](0025-let-breadcrumbs-own-navigation-history.md) | Let Breadcrumbs Own Navigation History | accepted | |
| [0026](0026-own-date-presentation-in-one-formatter.md) | One Date Presenter, and Locale Codes That Are Full BCP-47 Tags | accepted | |
| [0027](0027-archive-settled-cost-tracker-projects.md) | Archive Settled Cost Tracker Projects Instead of Completing the Project | accepted | 0011, Project completion only |
| [0028](0028-scope-project-lifecycle-permissions-by-application.md) | Scope Project lifecycle permissions by application | accepted | 0020 and 0027, lifecycle permission wiring only |
| [0029](0029-one-status-facet-for-cost-tracker-project-lists.md) | One Status facet for Cost Tracker Project lists | accepted | |
| [0030](0030-reserve-upload-quota-before-storage-and-refund-confirmed-failures.md) | Reserve upload quota before storage and refund only confirmed failures | accepted | |
| [0031](0031-restrict-participation-workspaces-to-partners.md) | Restrict Participation workspaces to Partner Organizations | accepted | 0016, surface access and routing only |
| [0032](0032-every-project-partnership-has-exactly-one-claim.md) | Every Project Partnership has exactly one Claim | accepted | 0006, Claim cardinality only; 0027, Claim cardinality only |
| [0033](0033-one-row-rule-for-the-cost-tracker-spa-shell.md) | One row rule for the Cost Tracker SPA shell | proposed | |
| [0034](0034-share-organization-role-authority-across-applications.md) | Share Organization role authority across applications | accepted | 0020 and 0028, application-dependent role authority |

[ADR-0023](0023-keep-known-email-participant-entry-app-owned.md) supersedes ADR-0005's known-email delivery mechanism only, affirming ADR-0013's app-owned Participant Invitations and #263's test governance. All other ADR-0005 requirements remain accepted.

ADR-0022 preserves the original shared-auth decision body from `1bd184f8` (formerly `0001-shared-auth-roles-and-factory.md`). Only accepted-status metadata was added; the collision-free identifier preserves its history without replacing the unrelated ADR-0001. ADR-0020 explicitly supersedes it.

[ADR-0019](0019-require-organization-country-and-synchronize-role-values.md) requires Organization country and synchronizes the shared role values. It supersedes ADR-0012's Calculator compatibility allowance and ADR-0004's stored coordinator spelling, not their authorization scopes.

ADR-0003 is superseded by ADR-0006, ADR-0007, and ADR-0011 together. ADR-0002 is superseded in part by ADR-0005.

ADR-0029 collapses the Project-list Archive and Settlement filters into one derived Status facet and removes the old URL parameters. It does not alter ADR-0011's settled rule, ADR-0027's archive decision or ADR-0028's lifecycle permissions.

ADR-0027 supersedes ADR-0011's separate Project-completion action and its availability rule only. Claim-owned progress, separate approval/payment and the rejection of manual Project-wide Claim phases remain accepted. Cost Tracker archive/reopen is implemented.

With explicit user approval, ADR-0014 and the related wording in ADR-0015–0017 received a
recording correction: the server-only evaluation restriction was an authoring error, not
an agreed decision. The requirement remains shared client/server permission and business
rules with authoritative server enforcement. This is not a reversal or supersession.

## Related

- Ubiquitous language: [GLOSSARY.md](../../GLOSSARY.md)
- Documentation index: [docs/README.md](../../docs/README.md)
- App contexts: [Calculator](../../apps/calculator/GLOSSARY.md) · [Cost Tracker](../../apps/cost-tracker/GLOSSARY.md) · [Documentation](../../apps/documentation/GLOSSARY.md) — [map](../../GLOSSARY-MAP.md)
