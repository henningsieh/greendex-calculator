import { randomUUID } from "node:crypto";

import { ORGANIZATION_ROLES } from "@greendex/auth/permissions";
import { db } from "@greendex/database";
import {
  account,
  claimHistoryTable as history,
  claimsTable as claims,
  member,
  organization,
  projectPartnerOrganizationsTable as partnerships,
  projectsTable as projects,
  user,
} from "@greendex/database/schema";
import { hashPassword } from "better-auth/crypto";
import { and, eq, inArray } from "drizzle-orm";

import { expect, registerPrivateValues, test } from "./fixtures/artifact-privacy";
import { postSignInWithRateLimitRetry } from "./fixtures/rate-limit-retry";

// API-setup exception: beforeAll seeds a verified disposable reviewer and
// credential account, Organizations, a membership, a Project, two Project
// Partnerships, and submitted Claims. No browser form that sends mail is submitted.
const reviewerId = randomUUID();
const email = `ct-review-${reviewerId}@example.invalid`;
const password = randomUUID();
const hostId = randomUUID();
const projectId = randomUUID();
const claimToApprove = {
  claimId: randomUUID(),
  partnershipId: randomUUID(),
  partnerId: randomUUID(),
  amount: "42.50",
};
const olderQueuedClaim = {
  claimId: randomUUID(),
  partnershipId: randomUUID(),
  partnerId: randomUUID(),
  amount: "86.25",
};
const queuedClaimsOldestFirst = [olderQueuedClaim, claimToApprove];
const claimIds = queuedClaimsOldestFirst.map(({ claimId }) => claimId);
const organizationIds = [
  hostId,
  ...queuedClaimsOldestFirst.map(({ partnerId }) => partnerId),
];
registerPrivateValues(password);

test.use({
  storageState: { cookies: [], origins: [] },
  viewport: { width: 1600, height: 900 },
  trace: "off",
  screenshot: "off",
  video: "off",
});

test.beforeAll(async () => {
  const now = new Date();
  const passwordHash = await hashPassword(password);
  await db.transaction(async (tx) => {
    await tx.insert(user).values({
      id: reviewerId,
      name: "CT Reviewer",
      email,
      emailVerified: true,
    });
    await tx.insert(account).values({
      id: randomUUID(),
      accountId: reviewerId,
      userId: reviewerId,
      providerId: "credential",
      password: passwordHash,
    });
    await tx.insert(organization).values(
      organizationIds.map<typeof organization.$inferInsert>((id) => ({
        id,
        slug: id,
        name: `CT Review ${id}`,
        country: "DE",
        createdAt: now,
      })),
    );
    await tx.insert(member).values({
      id: randomUUID(),
      userId: reviewerId,
      organizationId: hostId,
      role: ORGANIZATION_ROLES.OrganizationOwner,
      createdAt: now,
    });
    await tx.insert(projects).values({
      id: projectId,
      name: `CT Review ${projectId}`,
      organizationId: hostId,
      startDate: now,
      endDate: now,
      location: "Riga",
      country: "LV",
    });
    await tx.insert(partnerships).values(
      queuedClaimsOldestFirst.map(({ partnershipId, partnerId }) => ({
        id: partnershipId,
        projectId,
        organizationId: partnerId,
      })),
    );
    await tx.insert(claims).values(
      queuedClaimsOldestFirst.map<typeof claims.$inferInsert>(
        ({ claimId, partnershipId, amount }, index) => ({
          id: claimId,
          partnershipId,
          status: "submitted",
          reimbursementAmountEur: amount,
          updatedAt: new Date(now.getTime() + index * 1000),
        }),
      ),
    );
  });
});

test.afterAll(async () => {
  await db.transaction(async (tx) => {
    await tx.delete(history).where(inArray(history.claimId, claimIds));
    await tx.delete(projects).where(eq(projects.id, projectId));
    await tx
      .delete(organization)
      .where(inArray(organization.id, organizationIds));
    await tx.delete(user).where(eq(user.id, reviewerId));
  });
});

async function expectPersistedApproval() {
  const persisted = await db
    .select({ id: claims.id, status: claims.status })
    .from(claims)
    .where(inArray(claims.id, claimIds));
  expect(
    Object.fromEntries(persisted.map(({ id, status }) => [id, status])),
  ).toEqual({
    [claimToApprove.claimId]: "approved",
    [olderQueuedClaim.claimId]: "submitted",
  });
  const approvals = await db
    .select({ claimId: history.claimId, actorUserId: history.actorUserId })
    .from(history)
    .where(
      and(inArray(history.claimId, claimIds), eq(history.eventType, "approved")),
    );
  expect(approvals).toEqual([
    { claimId: claimToApprove.claimId, actorUserId: reviewerId },
  ]);
}

test("Hosting approves the selected Claim from the SPA queue exactly once", async ({
  page,
}) => {
  const signIn = await postSignInWithRateLimitRetry(
    page.request,
    email,
    password,
  );
  expect(signIn.ok(), "fixture reviewer signed in").toBe(true);

  const queuePath = "/en-GB/app/claim-reviews";
  await page.goto(queuePath);
  const indexURL = new URL(queuePath, page.url());
  const selectedURL = new URL(
    `${queuePath}/${claimToApprove.partnershipId}`,
    indexURL,
  );
  const index = page.getByTestId("claim-reviews-index").filter({ visible: true });
  const queue = page.getByTestId("claim-queue-context").filter({ visible: true });
  const rows = queue.getByTestId("claim-review-row");
  const rowToApprove = rows.and(
    page.locator(`[data-partnership-id="${claimToApprove.partnershipId}"]`),
  );
  const olderQueuedRow = rows.and(
    page.locator(`[data-partnership-id="${olderQueuedClaim.partnershipId}"]`),
  );
  const document = page
    .getByTestId("claim-review-main")
    .getByTestId("claim-document");
  const panel = page.getByTestId("claim-review-panel");
  const decision = panel.getByTestId("claim-decision-panel");
  const dialog = page
    .getByRole("dialog")
    .and(page.getByTestId("claim-decision-confirmation"));
  const approvalEvent = panel
    .getByTestId("claim-history")
    .locator('[data-history-event="approved"]');

  async function expectSelected(status: "submitted" | "approved") {
    await expect(page).toHaveURL(selectedURL.href);
    await expect(document).toBeVisible();
    await expect(document).toHaveAttribute(
      "data-partnership-id",
      claimToApprove.partnershipId,
    );
    await expect(document.getByTestId("claim-amount")).toHaveAttribute(
      "data-amount",
      claimToApprove.amount,
    );
    await expect(document.getByTestId("claim-status-badge")).toHaveAttribute(
      "data-status",
      status,
    );
    await expect(panel).toBeVisible();
    await expect(panel).toHaveAttribute(
      "data-partnership-id",
      claimToApprove.partnershipId,
    );
    await expect(panel.getByTestId("claim-amount")).toHaveAttribute(
      "data-amount",
      claimToApprove.amount,
    );
    await expect(decision.getByTestId("claim-status-badge")).toHaveAttribute(
      "data-status",
      status,
    );
  }

  async function expectApproved() {
    await expectSelected("approved");
    await expect(approvalEvent).toHaveCount(1);
    await expect(approvalEvent).toHaveAttribute("data-actor-id", reviewerId);
    await expectPersistedApproval();
  }

  async function expectQueueEviction() {
    await expect(olderQueuedRow).toBeVisible();
    await expect(rowToApprove).toHaveCount(0);
  }

  await test.step("Select the submitted Claim from the real queue", async () => {
    await expect(index).toBeVisible();
    await expect(rows).toHaveCount(2);
    await expect(rows.first()).toHaveAttribute(
      "data-partnership-id",
      olderQueuedClaim.partnershipId,
    );
    await expect(rowToApprove).toHaveAttribute("data-status", "submitted");
    await expect(olderQueuedRow).toBeVisible();
    await rowToApprove.click();
    await expectSelected("submitted");
    await expect(rowToApprove).toHaveAttribute("aria-current", "page");
  });

  await test.step("Approve and observe queue eviction before leaving the selected route", async () => {
    await decision.getByTestId("claim-decision-approve").click();
    await expect(dialog).toBeVisible();
    await dialog.getByTestId("claim-decision-confirm-approve").click();
    await expect(dialog).toBeHidden();
    await expectApproved();
    await expectQueueEviction();
  });

  await test.step("Back, Forward and reload without another approval", async () => {
    await page.goBack();
    await expect(page).toHaveURL(indexURL.href);
    await expect(index).toBeVisible();
    await expect(page.getByTestId("claim-reviews-panel-empty")).toBeVisible();
    await expectQueueEviction();

    await page.goForward();
    await expectApproved();
    await expectQueueEviction();

    await page.reload();
    await expectApproved();
    await expectQueueEviction();
  });
});
