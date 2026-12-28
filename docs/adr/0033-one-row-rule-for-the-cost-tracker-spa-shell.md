---
status: proposed
---

# One row rule for the Cost Tracker SPA shell

The Cost Tracker is being rebuilt as a single-page shell under `/app` on `@ui-sdk/react`. The shell
has four surfaces, and one rule decides what each of them shows:

```
links    destinations, then the list of the chosen destination
Mitte    the selected record
rechts   details and relations of the selected record
```

Roles decide which destinations exist, using the existing permission gates; no new authorization
concept is introduced.

## Decisions

- The icon column holds destinations only: Dashboard, Projekte, Antragsprüfungen, Partner,
  Organisation, and separately Konto and Suche. `/app` opens the Dashboard. A destination appears
  when its permission, role, or assignment gate allows it. Dashboard and Projects require authority
  for at least one Project scope, not a row in that scope. The Projects register offers each
  permitted scope even when it is empty. Row counts affect content, not navigation.
- Claim Reviews (German: Antragsprüfungen) lives at `/app/claim-reviews`. The navigation and
  direct page use the existing Claim Review queue gate: Organization Owners and Admins with
  Hosted Project read permission, or Project Coordinators assigned to a Hosted Project.
  Partner-only coordinators, unassigned coordinators, and Participants cannot open it. An
  eligible User sees a placeholder even when there are no Hosted Project rows. A Partner
  still works on its own Claim in the Project panel.
- The right panel is the User's surface. The User decides whether it is open, how wide it is, and
  which of the current scope's panels it shows; the scope offers its panels under the rule that a
  panel is a detail or relation of the middle's selection. For a Project those panels are its
  Erstattungsantrag, Teilnahmen and Auszahlungskonten; for a selected submitted Claim its Claim
  Review; for the Dashboard none. Open state, chosen panels and width are saved preferences, not
  properties of a link. The Project create form is an exception: `panel=new` opens the form for
  authorized staff on the Projects register. Closing the form restores the normal workspace.
- The Claim therefore has one place for both roles: the right panel of its Project, expanded for
  work. The Partner edits its Claim there, the Hosting side reviews each Partner's Claim there.
- Project Partnership stays a modelling concept. It binds a Partner to a Project and owns the Claim
  one-to-one (ADR-0032); it has no page, no destination and no panel of its own. Users see Partners,
  never Partnerships.
- New routes live beside the current `(protected)` routes until they replace them; release v0.2.0
  ends with every page on the new shell and the old pages deleted. No redirect layer is kept.

## Consequences

- `/partnerships/[id]/claim` (Partner) and `/partnerships/[id]/claim/review` (Hosting side) become
  one surface with two role-bound states.
- The right panel cannot be a single fixed component: it needs a register mapping "what is selected"
  to "which panel content". That register is the seam for every later destination.
- `/partnerships/[partnershipId]/page.tsx` renders a header without content and can be dropped with
  the old pages.
- Notifications are a separate use case with their own destination or bell, never a panel of the
  Project scope.
- Each destination needs its own gate entry, so the icon column stays the single place where
  navigation visibility is decided.

## Considered alternatives

- **Claim Review in the middle, Partner's Claim on the right:** rejected because the same object
  would then live in two places depending on the caller, and the Project would leave the middle while
  reviewing.
- **Claim Review as its own full page replacing the queue:** rejected because the queue stops being
  scannable; reviewing a series of Claims would mean going back and forth.
- **Project Partnership as a visible level between Project and Claim:** rejected because users never
  reason in Partnerships; the Partner's Project already implies the single Partnership.
- **Keep old routes with redirects:** rejected because there is no live system to protect.

