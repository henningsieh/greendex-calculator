import { randomBytes, randomUUID } from "node:crypto";

import { ORGANIZATION_ROLES } from "@greendex/auth/permissions";
import { expect, test, type Page } from "@playwright/test";

import { selectCountry } from "./fixtures/country-selector";
import { pickDate } from "./fixtures/date-picker";
import {
  NilsMailbox,
  readMailboxEnvironment,
  testRecipient,
} from "./fixtures/mailbox";

const BASE_URL =
  process.env.NILS_HAPPYPATH_BASE_URL ?? "https://cost-tracker.apps.sieh.org";
const mailboxEnvironment = readMailboxEnvironment();
const runId = randomUUID().slice(0, 8);
const password = `Nils-${randomUUID()}!`;

const accounts = {
  hosting: {
    email: testRecipient(
      mailboxEnvironment.EMAIL_TEST_RECIPIENT,
      `nils-${runId}-host`,
    ),
    name: `Nils Hosting ${runId}`,
    password,
  },
  partner: {
    email: testRecipient(
      mailboxEnvironment.EMAIL_TEST_RECIPIENT,
      `nils-${runId}-partner`,
    ),
    name: `Nils Partner ${runId}`,
    password,
  },
  participant: {
    email: testRecipient(
      mailboxEnvironment.EMAIL_TEST_RECIPIENT,
      `nils-${runId}-participant`,
    ),
    name: `Nils Participant ${runId}`,
    password,
  },
};

const names = {
  hostingOrganization: `Nils Hosting Organization ${runId}`,
  partnerOrganization: `Nils Partner Organization ${runId}`,
  project: `Nils Main Project ${runId}`,
  proof: `nils-proof-${runId}.pdf`,
};

function disposableIban() {
  // Reserved zero routing code; randomized account digits + mod-97 check digits.
  const accountDigits = [...randomBytes(10)]
    .map((byte) => String(byte % 10))
    .join("");
  const bban = `00000000${accountDigits}`;
  let remainder = 0;
  for (const digit of `${bban}131400`)
    remainder = (remainder * 10 + Number(digit)) % 97;
  return `DE${String(98 - remainder).padStart(2, "0")}${bban}`;
}

async function submitAuthForm(page: Page) {
  for (let attempt = 0; ; attempt += 1) {
    const responsePromise = page.waitForResponse((response) => {
      const path = new URL(response.url()).pathname;
      return (
        response.request().method() === "POST" &&
        (path === "/api/rpc/authentication/signIn" ||
          path === "/api/rpc/authentication/signUp")
      );
    });
    await page.getByTestId("auth-submit").click();
    const response = await responsePromise;
    if (response.status() === 429) {
      const retryAfter =
        Number(
          response.headers()["x-retry-after"] ??
            response.headers()["retry-after"],
        ) || 11;
      await response.body().catch(() => undefined);
      await page.waitForTimeout(Math.min(retryAfter * 1_000 + 500, 30_000));
      if (attempt >= 3)
        throw new Error("Authentication stayed rate limited after 4 attempts.");
      continue;
    }
    expect(response.ok(), "Authentication request did not succeed").toBe(true);
    return;
  }
}

async function signIn(page: Page, account: (typeof accounts)["hosting"]) {
  await page.goto("/login");
  await page.getByTestId("email").fill(account.email);
  await page.getByTestId("password").fill(account.password);
  await submitAuthForm(page);
  await page.waitForURL((url) => url.pathname.endsWith("/projects"));
  await expect(page.getByTestId("project-list")).toHaveAttribute(
    "data-hydrated",
    "true",
  );
}

async function signOut(page: Page) {
  const accountMenu = page.locator(
    'header [data-testid="account-menu-trigger"]:visible',
  );
  const standalone = page.getByTestId("sign-out").filter({ visible: true });
  await expect(accountMenu.or(standalone).first()).toBeVisible();
  if (await accountMenu.isVisible().catch(() => false)) {
    await expect(accountMenu).toBeEnabled();
    await accountMenu.click();
    await page.getByTestId("account-menu-sign-out").click();
  } else {
    await standalone.click();
  }
  await page.getByTestId("confirm-dialog-execute").click();
  await page.waitForURL(
    (url) =>
      url.pathname === "/" ||
      url.pathname === "/en-GB" ||
      url.pathname === "/en-GB/",
  );
}

async function registerAndVerify(
  page: Page,
  account: (typeof accounts)["hosting"],
) {
  const mailbox = new NilsMailbox(mailboxEnvironment);
  await mailbox.connect();
  try {
    const boundary = await mailbox.boundary();
    await page.goto("/register");
    await page.locator("#name").fill(account.name);
    await page.locator("#email").fill(account.email);
    await page.locator("#password").fill(account.password);
    await submitAuthForm(page);
    const progress = page.getByTestId("auth-verification-message");
    await expect(progress).toBeVisible();
    await expect(progress.locator("strong")).toBeVisible();
    const link = await mailbox.deliveredLink({
      boundary,
      recipient: account.email,
      subject: "Verify Your Email Address",
      baseUrl: BASE_URL,
      path: "/api/auth/verify-email",
      belongsToWorkflow: (_, html) => html.includes(account.name),
    });
    await page.goto(link);
    const setup = page.getByTestId("no-organization-access");
    await expect(setup).toBeVisible();
    await expect(page.getByRole("dialog")).toBeHidden();
  } finally {
    await mailbox.logout();
  }
}

async function expectFirstOrganizationProjects(page: Page) {
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByTestId("organization-switcher")).toBeVisible();
  await expect(page.getByTestId("projects-empty")).toBeVisible();
  await expect(
    page.getByTestId("new-project").filter({ visible: true }),
  ).toBeEnabled();
}

async function createProject(page: Page, name: string) {
  await page.goto("/projects");
  await expect(page.getByTestId("projects-empty")).toBeVisible();
  await expect(
    page.getByTestId("new-project").filter({ visible: true }),
  ).toBeEnabled();
  await page.getByTestId("new-project").filter({ visible: true }).click();
  const dialog = page.getByTestId("create-project-dialog");
  await dialog.locator("#new-project-name").fill(name);
  await pickDate(page, "new-project-start", "2027-04-01");
  await pickDate(page, "new-project-end", "2027-04-03");
  await dialog.locator("#new-project-location").fill("Berlin");
  await selectCountry(dialog.locator("#new-project-country"), "DE");
  await dialog.getByTestId("create-project").click();
  await expect(page.getByTestId("project-workspace")).toBeVisible({
    timeout: 90_000,
  });
  await expect(page.locator('[data-relationship="hosted"]')).toBeVisible();
  const projectId = new URL(page.url()).pathname.match(
    /\/projects\/([^/?]+)/,
  )?.[1];
  if (!projectId) throw new Error("Created Project id is missing from the URL.");
  return projectId;
}

async function openProject(
  page: Page,
  projectId: string,
  relationship: "hosted" | "partner",
) {
  await page.goto("/projects");
  await expect(page.getByTestId("project-list")).toHaveAttribute(
    "data-hydrated",
    "true",
  );
  const link = page
    .locator(`a[href$="/projects/${projectId}"]`)
    .filter({ visible: true })
    .first();
  await expect(link).toBeVisible();
  await link.click();
  const workspace = page
    .getByTestId("project-workspace")
    .and(page.locator(`[data-project-id="${projectId}"][data-hydrated="true"]`));
  await expect(workspace).toBeVisible();
  await expect(workspace).toHaveAttribute("data-relationship", relationship);
  return { workspace, link };
}

test("Nils' happy path matches the helper page against live staging", async ({
  page,
}) => {
  test.setTimeout(900_000);
  console.log(`[nils-happypath] run ${runId} against ${BASE_URL}`);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: new URL(BASE_URL).origin,
  });
  await page.setViewportSize({ width: 1280, height: 900 });

  let projectId = "";
  let partnershipId = "";
  let setupLink = "";
  let participantLink = "";
  let claimPath = "";
  let reviewPath = "";

  await test.step("Kapitel 0: Drei E-Mail-Adressen vorbereiten und Adresse 1 registrieren", async () => {
    console.log("[nils-happypath] chapter 0");
    await registerAndVerify(page, accounts.hosting);
  });

  await test.step("Kapitel 1: Hosting Organization und Project anlegen, Adresse 1 als Owner prüfen", async () => {
    console.log("[nils-happypath] chapter 1");
    const setup = page.getByTestId("no-organization-access");
    await setup.locator("#organization-name").fill(names.hostingOrganization);
    await selectCountry(setup.locator("#organization-country"), "DE");
    await setup.getByTestId("create-organization").click();
    await expect(setup).toBeHidden();
    await expectFirstOrganizationProjects(page);
    await page.reload();
    await expectFirstOrganizationProjects(page);

    projectId = await createProject(page, names.project);

    await page.getByTestId("sidebar-nav-organization").click();
    await expect(page).toHaveURL(/\/organization$/);
    await page.getByTestId("sidebar-nav-team").click();
    await expect(page).toHaveURL(/\/organization\/team$/);
    await expect(page.getByTestId("staff-members")).toBeVisible();
    const ownerRow = page
      .locator('[data-testid^="staff-member-"]')
      .filter({ hasText: accounts.hosting.email });
    await expect(ownerRow).toHaveCount(1);
    await expect(
      ownerRow.locator(
        `[data-testid="staff-role-${ORGANIZATION_ROLES.OrganizationOwner}"]`,
      ),
    ).toBeVisible();
  });

  await test.step("Kapitel 2: Partner Setup-Link für Adresse 2 erstellen und kopieren", async () => {
    console.log("[nils-happypath] chapter 2");
    await page.getByTestId("sidebar-nav-partner-organizations").click();
    await expect(page).toHaveURL(/\/partners$/);
    const directInvite = page.getByTestId("new-setup-link").filter({
      visible: true,
    });
    const moreActions = page.getByTestId("page-actions-more").filter({
      visible: true,
    });
    await expect(directInvite.or(moreActions).first()).toBeVisible();
    if (await directInvite.isVisible().catch(() => false)) {
      await directInvite.click();
    } else {
      await moreActions.click();
      await page.getByTestId("new-setup-link").click();
    }
    const creator = page.getByTestId("setup-link-creator");
    await expect(creator).toBeVisible();
    await creator
      .getByTestId("hosted-project-picker")
      .getByTestId("entity-combobox-trigger")
      .click();
    const popup = page.locator('[data-slot="popover-content"][data-open]');
    await popup.getByTestId("entity-search").fill(projectId);
    await popup.locator(`[role="option"][data-entity-id="${projectId}"]`).click();
    await expect(
      creator
        .getByTestId("hosted-project-picker")
        .getByTestId("entity-combobox-trigger"),
    ).toHaveAttribute("aria-expanded", "false");
    await creator.locator("#setup-email").fill(accounts.partner.email);
    await creator.getByTestId("create-setup-link").click();
    const field = creator.locator("#recipient-link");
    await expect
      .poll(async () =>
        /\/setup-links\/[^?]+\?secret=/.test(
          await field.evaluate((node) =>
            node instanceof HTMLOutputElement ? node.value : "",
          ),
        ),
      )
      .toBe(true);
    setupLink = (
      await field.evaluate((node) =>
        node instanceof HTMLOutputElement ? node.value : "",
      )
    ).trim();
    await creator.getByTestId("copy-setup-link").click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      setupLink,
    );
    await page.keyboard.press("Escape");
    await expect(creator).toBeHidden();
    await signOut(page);
  });

  await test.step("Kapitel 3: Adresse 2 registrieren, Partner Organization gründen und Partner Project öffnen", async () => {
    console.log("[nils-happypath] chapter 3");
    await registerAndVerify(page, accounts.partner);
    await page.goto(setupLink);
    await expect(page.locator("#setup-name")).toBeVisible();
    await page.locator("#setup-name").fill(names.partnerOrganization);
    await selectCountry(page.locator("#setup-country"), "DE");
    await page.getByTestId("complete-setup").click();
    const selection = page.getByTestId(/^use-setup-organization-/);
    const openPartnerProject = page.getByTestId("open-partner-project");
    if (await selection.isVisible().catch(() => false)) {
      await selection.first().click();
    }
    await expect(openPartnerProject).toBeVisible();
    const destination = await openPartnerProject.getAttribute("href");
    if (!destination) throw new Error("Partner Project link has no destination.");
    await Promise.all([
      page.waitForURL(new URL(destination, page.url()).href),
      openPartnerProject.click(),
    ]);
    const workspace = page.getByTestId("project-workspace");
    await expect(workspace).toHaveAttribute("data-relationship", "partner");
    const claimLink = page
      .locator('a[href*="/partnerships/"][href$="/claim"]')
      .first();
    const claimHref = await claimLink.getAttribute("href");
    const match = claimHref?.match(/\/partnerships\/([^/]+)\/claim$/);
    if (!match?.[1])
      throw new Error("Partner Claim link is missing its Partnership id.");
    partnershipId = match[1];
  });

  await test.step("Kapitel 4: Participant Registration Link erstellen, Adresse 3 registrieren und beitreten", async () => {
    console.log("[nils-happypath] chapter 4");
    await page.getByTestId("coordinate-participants").click();
    await expect(page).toHaveURL(
      new RegExp(`/partnerships/${partnershipId}/participations$`),
    );
    await expect(page.getByTestId("project-participations")).toBeVisible();
    await page.getByTestId("participation-tab-invitations").click();
    await page.getByTestId("create-registration-link").click();
    const linkField = page.locator("#new-participant-link");
    await expect(linkField).not.toBeEmpty();
    participantLink = (await linkField.inputValue()).trim();
    await page.getByTestId("copy-new-registration-link").click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      participantLink,
    );
    await signOut(page);

    await registerAndVerify(page, accounts.participant);
    await page.goto(participantLink);
    await expect(page.getByTestId("participant-agreement")).toBeVisible();
    await page.getByTestId("participant-name").fill(accounts.participant.name);
    await selectCountry(page.getByTestId("participant-country"), "DE");
    await page.getByTestId("accept-participant-agreement").check();
    await page.getByTestId("join-project").click();
    await page.waitForURL((url) => url.pathname.endsWith("/participant"));
    await expect(page.getByTestId("participant-dashboard")).toHaveAttribute(
      "data-dashboard-state",
      "ready",
    );

    // The participant page has no account menu. Use the protected shell to switch role.
    await page.goto("/projects");
    await expect(
      page
        .getByTestId("sign-out")
        .or(page.locator('header [data-testid="account-menu-trigger"]:visible'))
        .first(),
    ).toBeVisible();
    await signOut(page);
    await signIn(page, accounts.partner);
    await openProject(page, projectId, "partner");
    await page.getByTestId("coordinate-participants").click();
    await expect(page.getByTestId("project-participations")).toBeVisible();
    await expect(
      page.locator('[data-testid^="joined-participant-"]').first(),
    ).toBeVisible();
  });

  await test.step("Kapitel 5: Payout Account, Claim draft, Journey, Reisekosten, Beleg und Einreichung", async () => {
    console.log("[nils-happypath] chapter 5");
    await openProject(page, projectId, "partner");
    await page.getByTestId("open-claim-workspace").click();
    await expect(page).toHaveURL(
      new RegExp(`/partnerships/${partnershipId}/claim$`),
    );
    claimPath = new URL(page.url()).pathname;

    await page.getByTestId("payout-account-create").waitFor({ state: "visible" });
    await page.locator("#account-holder").fill(names.partnerOrganization);
    await page.locator("#account-iban").fill(disposableIban());
    await page.getByTestId("payout-account-create").click();
    await expect(page.getByTestId("claim-payout-select")).toBeVisible();
    await page.locator("#claim-payout-select").selectOption({ index: 1 });
    await page.getByTestId("claim-create").click();
    await expect(
      page.locator('[data-draft-status="in_preparation"]'),
    ).toBeVisible();
    await page.reload();
    await expect(
      page.locator('[data-draft-status="in_preparation"]'),
    ).toBeVisible();

    await page.locator("#journey-person").selectOption({ index: 1 });
    await page.locator("#journey-origin").fill("Berlin");
    await page.locator("#journey-destination").fill("Riga");
    await page.locator("#journey-type").selectOption("round-trip");
    await page.locator("#journey-distance").fill("850.25");
    await page.getByTestId("journey-save").click();
    await expect(page.locator("#journey-person option")).toHaveCount(1);

    await page.locator("#cost-profile").selectOption("train");
    await page.locator("#cost-amount").fill("100.00");
    await page.locator("#cost-method").selectOption("equal");
    await page
      .locator('[data-testid="cost-participations"] input[type="checkbox"]')
      .first()
      .check();
    await page.getByTestId("cost-save").click();
    await expect(
      page
        .getByTestId("claim-cost-table")
        .locator('li[data-transport-profile="train"][data-amount-eur="100.00"]'),
    ).toBeVisible();

    await page.locator("#proof-file").setInputFiles({
      name: names.proof,
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n1 0 obj <</Type /Catalog>> endobj\n%%EOF\n"),
    });
    const uploadResponse = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/proof-documents" &&
        response.request().method() === "POST",
      { timeout: 60_000 },
    );
    await page.getByTestId("proof-upload").click();
    expect((await uploadResponse).status()).toBe(201);
    const linkSelect = page.locator('select[id^="link-"]').first();
    await expect(linkSelect.locator("option")).toHaveCount(2);
    await linkSelect.selectOption({ index: 1 });
    await expect(linkSelect.locator("option")).toHaveCount(1);

    const checklist = page.locator('[data-testid="submission-checklist"]');
    await expect(checklist.getByRole("listitem")).toHaveCount(7);
    await expect(checklist.locator('li[data-state="passed"]')).toHaveCount(7);
    await page.getByTestId("claim-submit").click();
    await expect(page.getByTestId("claim-submit-confirm")).toBeEnabled();
    await page.getByTestId("claim-submit-confirm").click();
    await expect(page.locator('[data-draft-status="submitted"]')).toBeVisible();
    await expect(page.getByTestId("claim-locked")).toBeVisible();
    await expect(page.getByTestId("cost-save")).toHaveCount(0);
    await expect(page.getByTestId("journey-save")).toHaveCount(0);
    await expect(page.getByTestId("claim-submit")).toHaveCount(0);
    await expect(
      page
        .getByTestId("claim-history")
        .locator('[data-history-event="submitted"]'),
    ).toBeVisible();
    await page.reload();
    await expect(page.locator('[data-draft-status="submitted"]')).toBeVisible();
    await expect(page.getByTestId("claim-submit")).toHaveCount(0);
  });

  await test.step("Kapitel 6: Host fordert Korrektur an, Partner korrigiert, Host genehmigt unpaid", async () => {
    console.log("[nils-happypath] chapter 6");
    await signOut(page);
    await signIn(page, accounts.hosting);
    await page.getByTestId("sidebar-nav-claim-review").click();
    await expect(page).toHaveURL(/\/claims$/);
    await expect(
      page.locator('[data-testid="review-queue"][data-hydrated="true"]'),
    ).toBeVisible();
    const queueEntry = page
      .locator(`a[href$="/partnerships/${partnershipId}/claim/review"]`)
      .filter({ visible: true })
      .first();
    await expect(queueEntry).toBeVisible();
    await queueEntry.click();
    await expect(page).toHaveURL(
      new RegExp(`/partnerships/${partnershipId}/claim/review$`),
    );
    reviewPath = new URL(page.url()).pathname;
    const review = page.getByTestId("claim-review");
    await expect(review).toBeVisible();
    await expect(
      review.locator('[data-review-status="submitted"]'),
    ).toBeVisible();

    const downloadLink = review
      .locator('a[data-testid^="download-proof-"]')
      .first();
    const downloadPromise = page.waitForEvent("download");
    await downloadLink.click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe(names.proof);
    expect(await download.failure()).toBeNull();

    await review.getByTestId("claim-decision-requestCorrection").click();
    await review
      .locator("#decision-reason")
      .fill("Bitte den Ursprung korrigieren.");
    await review.getByTestId("claim-decision-confirm-requestCorrection").click();
    await expect(
      review.locator('[data-review-status="correction_requested"]'),
    ).toBeVisible();

    await signOut(page);
    await signIn(page, accounts.partner);
    await page.goto(claimPath);
    await expect(page.getByTestId("claim-correction-notice")).toBeVisible();
    await page
      .getByTestId(/^correct-journey-/)
      .first()
      .click();
    await page
      .getByTestId(/^journey-correction-.*-origin$/)
      .first()
      .fill("Tallinn");
    await page.getByTestId("journey-correction-save").click();
    const checklist = page.locator('[data-testid="submission-checklist"]');
    await expect(checklist.getByRole("listitem")).toHaveCount(7);
    await expect(checklist.locator('li[data-state="passed"]')).toHaveCount(7);
    await page.getByTestId("claim-submit").click();
    await expect(page.getByTestId("claim-submit-confirm")).toBeEnabled();
    await page.getByTestId("claim-submit-confirm").click();
    await expect(page.locator('[data-draft-status="submitted"]')).toBeVisible();
    await expect(
      page
        .getByTestId("claim-history")
        .locator('[data-history-event="resubmitted"]'),
    ).toBeVisible();

    await signOut(page);
    await signIn(page, accounts.hosting);
    await page.goto(reviewPath);
    const approvedReview = page.getByTestId("claim-review");
    await expect(
      approvedReview.locator('[data-review-status="submitted"]'),
    ).toBeVisible();
    await approvedReview.getByTestId("claim-decision-approve").click();
    await approvedReview.getByTestId("claim-decision-confirm-approve").click();
    await expect(
      approvedReview.locator('[data-review-status="approved"]'),
    ).toBeVisible();
    await expect(
      approvedReview.getByTestId("review-approved-reimbursement"),
    ).toBeVisible();
    await expect(
      approvedReview.locator('[data-review-status="paid"]'),
    ).toHaveCount(0);
  });
});
