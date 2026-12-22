# Cost Tracking

Cost Tracker records journey-ticket costs for Project Participants through Project-specific Partners. Shared terms are defined in [GLOSSARY.md](../../GLOSSARY.md).

## Language

**Project Partnership**:
The assignment of one Partner to one Project, not a global relationship between Organizations. A Project may have zero or more Project Partnerships with distinct Partners.
_Avoid_: Organization Partnership, Organization role

**Hosting Organization**:
The Organization that owns the Project, not a type or attribute of Organization.
_UI label (de)_: Gastgeberorganisation.
_Avoid_: Host Organization, Host

**Partner**:
An Organization assigned to one Project through a Project Partnership. The same Organization may be the Hosting Organization of another Project.
_UI labels_: Partner (plural: Partners); German: Partner (plural: Partner). A Partner is the assigned Organization; the Partnership is the assignment.
_Avoid_: Partner Organization, Partner Organisation, Partnerorganisation

**Hosted Project**:
A Project viewed from the Organization that owns it.
_UI label (de)_: Gastgeberprojekt.

**Partner Project**:
A Project viewed from an Organization assigned to it as a Partner.
_UI label (de)_: Partnerprojekt.

**Project Participation**:
The record that one User takes part in one Project, belonging to the Project rather than to a Partner.
_UI label_: Participation (plural: Participations); German: Teilnahme (plural: Teilnahmen), short for Projektteilnahme. Use this label when working with Project Participation records, including in the Partner workspace.
_Avoid_: Partner's participants, Membership, Invitee

**Participant**:
The person, not the Project Participation record. The Hosted Project overview shows Participants grouped by the Organization they represent.
_UI label_: Participant (plural: Participants); German: teilnehmende Person (plural: Teilnehmende).

**Participant Agreement**:
The app-wide, versioned EU–Erasmus agreement in Cost Tracker, accepted by a User rather than by a Project Participation.
_Avoid_: Rules, Project-specific agreement

**Invitee**:
A person targeted by a Participant Invitation or Participant Registration Link before a Project Participation exists for them in that Project.
_Avoid_: Participant, Project Participation

**Participant Onboarding**:
The workflow through which an Invitee becomes a Participant in a Project using a Participant Invitation or Participant Registration Link, including authentication, required information, and acceptance of the current Participant Agreement.
_Avoid_: Participant Entry (when naming the complete workflow), Organization Onboarding

**Participant Invitation**:
An app-owned invitation bound to one email address, issued by the Partner administering a Project Partnership.
_Avoid_: Participant Registration Link, Organization Invitation, Better Auth invitation

**Participant Registration Link**:
A shareable, app-owned participant entry point issued by the Partner administering a Project Partnership, not bound to an email address.
_Avoid_: Participant Invitation, Organization Invitation, bearer token

**Organization Invitation**:
An invitation into an Organization role for colleagues, distinct from participant entry into a Project Partnership.
_Avoid_: Participant Invitation, Participant Registration Link, Group Organizer Invitation

**Group Organizer Invitation**:
An email-bound invitation to coordinate the Partner side of one Project Partnership, without Organization-wide authority.
_Avoid_: Organization Invitation, Staff Invitation, Participant Invitation

**Review Task**:
A review work item scoped to one Project Partnership concerning duplicate identity within a Project.
_Avoid_: Claim Review (the Host-view review of a Claim, not a duplicate-identity check), inline notice (as storage)

**Claim**:
One Partner's request for reimbursement of its travel costs within one Project Partnership. It groups Travel Cost Entries, Proof Documents, Cost Allocations, and a Payout Account, and moves through submission, review, approval or rejection, and payment. The Claim carries one EUR amount: the estimated reimbursement while awaiting review, the approved amount once approved. Only a Claim in preparation has no amount. Every Project Partnership has exactly one Claim ([ADR-0032](../../docs/adr/0032-every-project-partnership-has-exactly-one-claim.md)), so a Project has one Claim per Partner. Claim is the Partner-view term; the Hosting Organization works with the same record as a Claim Review.
_UI labels_: Claim (plural: Claims); German: Erstattungsantrag (plural: Erstattungsanträge). Always use the full label; short forms are never used.
_Avoid_: Anträge (short form — never use), Claim Review (the Host-view review of the same record, not a synonym for the request), funding request (generic: the Project's own grant application is one too), Cost Submission, Antrag (unqualified, collides with the Erasmus+ payment request), Forderung (an accounting receivable, not a request that can be rejected), Claim Participant, Claimant

**Claim Review**:
The Hosting Organization's review of one submitted Claim within one Project Partnership, covering correction requests, approval or rejection, and payment recording. Claim Review is the Host-view term for working with a Partner's Claim; the request itself remains a Claim.
_UI labels_: Claim Review (plural: Claim Reviews); German: Antragsprüfung (plural: Antragsprüfungen). Use these labels for the Hosting Organization’s review workspace, links and actions. Use the plural for the menu, breadcrumb, overview and table. Descriptions can name the submitted Claims being reviewed. The Partner workspace uses Claim or Erstattungsantrag.
_Avoid_: Anträge (short form — never use), Claim (the Partner-view request under review, not the review itself), Review Task (a duplicate-identity work item, not a Claim decision), Claim history / Antragsverlauf (the event log of a Claim Review, not the review), Prüfung (unqualified, collides with generic checks)

**Claim in preparation**:
A Claim in its initial preparation state before its first submission. This describes the Claim, not a Project-wide preparation phase; a Claim returned for correction has a separate state.
_Avoid_: Editable (as a status name), Project preparation phase

**Settled Claim**:
A Claim that is paid or rejected, with no payment remaining to be recorded under its current decision.
_Avoid_: Approved Claim (when meaning settled)

**Cost Tracker Project archive**:
The confirmed closure of a Project's Claim administration, with a settled Claim for every Project Partnership or no Partnerships present. It is not the end of the real-world Project.
_Avoid_: Project completion, Cost Submission Window

**Project list status**:
The lifecycle-masked value shown in the Cost Tracker Project list: `archived`, `ready` (an active Project whose Partnerships all have settled Claims), or `open` (an active Project with at least one missing or unsettled Claim). It is a derived read-only projection over the Project archive flag and the Claim settled rule, not its own state machine.
_Avoid_: Settlement filter and archive filter as separate facets, stored list status

**Payout Account**:
A reusable bank account owned by one Partner and selected by a Project Partnership for its Claim.
_UI label (de)_: Auszahlungskonto (plural: Auszahlungskonten).
_Avoid_: Claim bank details

**Proof Document**:
An uploaded receipt, invoice, or ticket supporting one or more Travel Cost Entries in the same Claim.
_UI label (de)_: Beleg (plural: Belege).
_Avoid_: Travel Cost Entry, Ticket (as a generic Cost Tracker entity)

**Ticket**:
An everyday real-world term for a travel document that may serve as a Proof Document, not a canonical Cost Tracker domain entity.
_Avoid_: Travel Cost Entry, Cost Allocation, generic Proof Document

**Travel Cost Entry**:
The exact EUR cost recorded for one configured transport choice, potentially covering several Project Participations.
_UI label (de)_: Reisekostenposition (plural: Reisekostenpositionen).
_Avoid_: Ticket (when referring to the cost record), Participant Journey

**Cost Allocation**:
The association between one Travel Cost Entry and one covered Project Participation.
_UI label (de)_: Kostenzuordnung (plural: Kostenzuordnungen).
_Avoid_: Beneficiary, Claimant

**Coordination** (internal, not a domain entity):
Authority to coordinate one Hosted Project for its Hosting Organization or one Project Partnership for its Partner. Coordination describes the scope of authority, not a role or a separate entity.
_Avoid_: CoordinationId, CoordinationIdSchema, coordination object, coordination helper module
