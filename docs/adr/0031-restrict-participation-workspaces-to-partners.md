---
status: accepted
supersedes: [0016]
---

# Restrict Participation workspaces to Partner Organizations

## Decision

The Hosting Organization monitors Participations through the read-only Project report.
The report includes every Partner Organization in the Project, including those with no
Participations. It shows participation and agreement counts without linking to a Partner's
workspace.

The Partnership Participation list and details pages are Partner workspaces. Hosting
staff cannot read them, even when they can view the Project report. Their canonical routes
use `participations`; the former `participants` routes are not retained.

Claim workflows retain the people read they need. That read does not expose Participant
Invitations or Registration Links, which belong to the Partner workspace.

## Why

ADR-0016 allowed Hosting staff to read the Partner workspace. That exposed entry issuance
information outside the workflow that owns it and made the report a path into a workspace
where the Host has no actions. A separate Claim read preserves Claim navigation without
granting access to those issuance details.

## Consequences

Authorization must be enforced by the server for both list and detail reads. The report
must start from Partnerships rather than only existing Participations so that a zero count
is visible. Links and breadcrumbs use the canonical routes; legacy URLs return 404.

This decision supersedes ADR-0016's surface access and routing choices. Its detail-editing
and row-removal placement rules remain in effect.
