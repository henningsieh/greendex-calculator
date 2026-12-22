# e2e_nils_happypath

Live-staging acceptance story that mirrors Nils' helper page
<https://nils.apps.sieh.org> chapter by chapter against the deployed Cost
Tracker build (`cost-tracker.apps.sieh.org`). It intentionally stays outside the
repository's regular E2E suite because it registers real accounts and reads
verification mail.

## What it proves

The single serial Playwright story follows Nils' 8 stations:

1. Chapter 0: three addresses; register and verify the Hosting address.
2. Chapter 1: create the Hosting Organization and Project; owner row in Team.
3. Chapter 2: issue and copy the Partner Setup Link for the Partner address.
4. Chapter 3: register the Partner address, create the Partner Organization,
   open the Partner Project.
5. Chapter 4: create the Participant Registration Link, register the Participant
   address, join the Project, then check `Joined Participations` as the Partner.
6. Chapter 5: Payout Account, Claim draft, Participant Journey, 100.00 EUR cost,
   Proof Document upload/link, 7/7 checklist, submit and lock.
7. Chapter 6: Host requests correction, Partner corrects the Journey and
   resubmits, Host approves unpaid (no payment recording).
8. Feedback chapter is human-only and not automated.

## Target and data

- Default base URL: `https://cost-tracker.apps.sieh.org`. Override with
  `NILS_HAPPYPATH_BASE_URL` when needed.
- Every run uses fresh plus aliases of the dedicated mailbox from
  `apps/cost-tracker/.env` (`EMAIL_TEST_RECIPIENT`), for example
  `greendex-testing+nils-<run>-host@apps.sieh.org`. These test addresses are
  **only** for this suite; Nils' own addresses are never used by automation.
- Each run creates a uniquely named Hosting Organization, Project, Partner
  Organization and Participant, plus a Claim and uploaded Proof Document in
  staging. The data is left in staging for inspection; the unique run suffix is
  in every name. Verification mail is retained in the dedicated mailbox.
- No local servers, database connection, build, migration or seed are required.
  The suite drives the live UI and reads verification links over IMAP.

## Run

```bash
pnpm --dir apps/cost-tracker exec playwright test --config=e2e_nils_happypath/playwright.config.ts
```

Prerequisites: `apps/cost-tracker/.env` contains the approved mailbox
configuration (`SMTP_*`, `IMAP_*`, `EMAIL_TEST_*`). The live staging app must be
healthy and its `NEXT_PUBLIC_BASE_URL` must match the target origin so mail links
point back to it. Traces, screenshots and video are disabled to keep
verification links out of artifacts.
