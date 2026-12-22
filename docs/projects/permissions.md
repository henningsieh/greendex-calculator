# Shared Project Permissions and Participant Authentication

Status: approved target model. The current Calculator and Cost Tracker implementations do not yet implement this model completely.

This document owns the cross-application permission model. Domain names follow the [canonical glossary](../../GLOSSARY.md). Read [ADR-0002](../adr/0002-integrate-participants-with-better-auth.md), [ADR-0004](../adr/0004-scope-project-coordination-through-assignments.md), and [ADR-0005](../adr/0005-require-authenticated-participant-onboarding.md).

**Shared authority:** [ADR-0034](../adr/0034-share-organization-role-authority-across-applications.md) requires the same role authority in Calculator and Cost Tracker. Differences in the implementation tables below describe current behavior to reconcile, not exceptions to the shared policy.

## Two authorization questions

```text
Better Auth role                         → what type of action may a User perform?
Project relationship or assignment        → for which exact Project or Project Partnership?
```

Neither answer replaces the other. A role never grants access to every Project, and a Project relationship never grants Organization-wide authority.

## Organization Membership roles

| Greendex name | Better Auth role | Meaning |
| --- | --- | --- |
| Organization Owner | `owner` | Full authority over one Organization, including Organization-level users and settings. |
| Organization Admin | `admin` | Organization-wide administrative authority below the Owner. |
| Project Coordinator | `coordinator` | Coordination capability narrowed by an explicit hosted-Project or Project-Partnership assignment. |
| Participant | `participant` | Participant-facing capability narrowed by the User's own Project Participation. |

Both apps use only the four shared role values above; unknown and omitted grants are refused. [ADR-0019](../adr/0019-require-organization-country-and-synchronize-role-values.md) replaces the former Calculator compatibility values.

Project lifecycle workflows remain application-specific under [ADR-0028](../adr/0028-scope-project-lifecycle-permissions-by-application.md), but Organization role authority is shared under ADR-0034. Project deletion remains reserved to Organization Owners in the target model.

Library table/field names and ordinary Membership wording are unaffected.

Role lists derive from the shared auth constants rather than separate app-owned lists. Only defined shared role values may be invited, assigned, or seeded; staff invitations remain limited to `owner` and `admin`.

The canonical enumeration order is `owner`, `admin`, `coordinator`, `participant`: [`ORGANIZATION_ROLES`](../../packages/config/src/organization-roles.ts) declares `OrganizationOwner`, `OrganizationAdmin`, `ProjectCoordinator`, then `Participant`. Both application role maps and every locale's `organization.roles` block follow this order, so role selectors enumerate consistently.

[`assertRoleMapCoversRoles`](../../packages/auth/src/permissions.ts) rejects missing, extra, unknown, or reordered role-map keys. It validates structure only, not permission statements. The [role contract tests](../../packages/auth/src/permissions.test.ts) lock constant-key order and distinct role values, and validate both application maps. Enumeration order does not change authorization grants or assignment scope.

One Membership may hold several roles. Assigning `participant` or `coordinator` never removes an existing role.

## Project Coordinator scope

### Runtime role identifiers

Cost Tracker maps Better Auth `owner` to `organisationOwner` (exact spelling), `admin` to `organizationAdmin`, and `participant` to `projectParticipant`. Calculator retains `legacyCalculatorAdminRole` for its existing `admin` behavior. A Participant Role may coexist with other roles on the same Organization Membership and does not identify which Projects the User participates in.

ADR-0004 defines one `coordinator` role with two possible scopes:

- A Project Coordinator assigned to a Project hosted by their Organization performs Host-side coordination for that Project only.
- A Project Coordinator assigned to their Organization's Project Partnership performs Partner-side coordination for that Partnership only.

Organization Owners and Organization Admins retain Organization-wide authority. Project Coordinator assignments never grant Organization management authority.

UI wording is `Project Coordinator` for Hosting Organization scope and `Group Organizer` for Partner Organization scope. The role alone grants neither Organization-wide authority nor access to an unassigned Project.

## Participant onboarding

Every new Participant uses a Better Auth User account. There is no unauthenticated participant workflow and no secret personal dashboard link.

A Participant may join one Project Partnership in either of two ways:

1. **Known email:** a Better Auth Invitation to the Project's Hosting Organization grants the `participant` role after the recipient signs in and completes onboarding.
2. **Email unknown:** a reusable, app-owned Participant Registration Link identifies one Project Partnership and may be shared through WhatsApp or another channel. A recipient signs in or creates an account and completes the same onboarding.

A Better Auth Invitation is always an invitation into the inviting Organization. A Participant Registration Link is not a Better Auth Invitation.

Both routes end identically:

- the User has a Membership in the Project's Hosting Organization with the `participant` role;
- the User has one Project Participation for that Project;
- that Project Participation identifies the represented Partner Organization through its Project Partnership.

A User may have several Hosting-Organization Memberships and several Project Participations. A User may retain only one Project Participation per Project; attempting to join the same Project through a second Partner Organization is blocked.

A Participant dashboard lists only the User's Project Participations. A Hosting-Organization Membership alone never exposes unrelated Projects.

## App-wide participant profile and agreement

Participant profile data and agreement answers are centralized for the User rather than duplicated per Project Participation. The EU–Erasmus agreement is app-wide, versioned, and preserved when accepted.

A recipient completes their profile and accepts the current agreement version before their Participant access becomes valid. A newer agreement version blocks further participant actions until accepted. Previous accepted versions remain historical evidence.

## Authorization

- Organization Owners and Organization Admins of a Hosting Organization may access Participant profiles across its hosted Projects.
- Project Coordinators may access profiles and perform staff actions only within their explicit hosted-Project or Project-Partnership assignments.
- Partner Organization staff access Participants only through their assigned Project Partnerships.
- Participant personal access requires both the `participant` role in the Hosting Organization and the User's own Project Participation.
- Client-side checks control presentation only; server-side authorization is authoritative.

## Shared Project authority

Both applications scope Project Coordinator access to explicit assignments. Calculator exposes Hosted Project coordination but does not expose a Partner-side workspace; Cost Tracker exposes both. A Group Organizer grant cannot select or edit a Hosted Project in Calculator. A User who also holds a Participant Role can still access their own Project Participation without inheriting unrelated Project access.

| Stored role | create | read | update | delete |
| --- | --- | --- | --- | --- |
| `owner` | Own Organization | Own Organization | Own Organization | Own Organization |
| `admin` | Own Organization | Own Organization | Own Organization | No |
| `coordinator` | No | Explicit assignment | Explicit assignment | No |
| `participant` | No | Own Project Participation | No | No |

The shared [coordination policy](../../packages/auth/src/project-coordination.ts) evaluates the current Membership and the exact assignment in the active Organization. The [shared auth factory](../../packages/auth/src/server-auth.ts) selects the role statements in [permissions.ts](../../packages/auth/src/permissions.ts). The lifecycle differences below are outside the Group Organizer grant and are not changed by it.

### Project lifecycle role grants today

`calculatorProjectLifecycle` and `costTrackerProjectLifecycle` each declare `archive` and `reopen`. The generic `project` resource has no lifecycle actions or aliases.

| Application | Stored role | Archive scope | Reopen scope |
| --- | --- | --- | --- |
| Calculator | `owner` | organization | organization |
| Calculator | `admin` | assigned | assigned |
| Calculator | `coordinator` | denied | denied |
| Calculator | `participant` | denied | denied |
| Cost Tracker | `owner` | organization | organization |
| Cost Tracker | `admin` | organization | organization |
| Cost Tracker | `coordinator` | assigned | denied |
| Cost Tracker | `participant` | denied | denied |

Organization scope requires ownership by the active Organization. Assigned scope additionally requires the acting User's hosted-Project assignment. Partner-side assignments do not qualify. Current Membership and assignment records are read on each command, including archived Projects. Roles combine only within the same application and action; absent grants deny.

[`permissions.ts`](../../packages/auth/src/permissions.ts) owns the canonical Better Auth statements and scoped lifecycle declaration alongside all other permissions. Resource and action types derive from those statements; native lifecycle grants and runtime scope requirements derive from the same scope metadata. [`project-lifecycle-authorization.ts`](../../packages/auth/src/project-lifecycle-authorization.ts) supplies the full executor-backed decision used by commands and list/detail availability. Static permission imports do not initialize a database. The server fixes the canonical resource and never trusts client capability claims.
