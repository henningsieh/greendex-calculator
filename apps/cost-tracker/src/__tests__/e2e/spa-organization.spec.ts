import { randomUUID } from "node:crypto";

import { ORGANIZATION_ROLES } from "@greendex/auth/permissions";
import { db } from "@greendex/database";
import {
  account,
  invitation,
  member,
  organization,
  user,
} from "@greendex/database/schema";
import type { Page } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import { and, eq, inArray } from "drizzle-orm";

import { expect, registerPrivateValues, test } from "./fixtures/artifact-privacy";

const suffix = randomUUID();
const owner = {
  id: randomUUID(),
  organizationId: randomUUID(),
  name: `SPA Organization ${suffix}`,
  email: `spa-organization-${suffix}@example.invalid`,
  password: randomUUID(),
};
const withoutMembership = {
  id: randomUUID(),
  email: `spa-organization-empty-${suffix}@example.invalid`,
  password: randomUUID(),
};
const coordinator = {
  id: randomUUID(),
  email: `spa-organization-coordinator-${suffix}@example.invalid`,
  password: randomUUID(),
};
registerPrivateValues(owner.password, withoutMembership.password);
registerPrivateValues(coordinator.password);

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  await page.getByTestId("email").fill(email);
  await page.getByTestId("password").fill(password);
  await page.getByTestId("auth-submit").click();
  await page.waitForURL(/\/app|\/projects/);
}

async function openDestination(page: Page) {
  await signIn(page, owner.email, owner.password);
  await page.goto("/en-GB/app/organization");
  await expect(page.getByTestId("spa-organization")).toBeVisible();
}

test.use({ storageState: { cookies: [], origins: [] } });
test.describe.serial("SPA Organization destination", () => {
  test.setTimeout(90_000);

  test.beforeAll(async () => {
    const now = new Date();
    await db.insert(user).values([
      {
        id: owner.id,
        name: "SPA Organization Owner",
        email: owner.email,
        emailVerified: true,
      },
      {
        id: withoutMembership.id,
        name: "SPA Organization Without Membership",
        email: withoutMembership.email,
        emailVerified: true,
      },
      {
        id: coordinator.id,
        name: "SPA Organization Coordinator",
        email: coordinator.email,
        emailVerified: true,
      },
    ]);
    await db.insert(account).values([
      {
        id: randomUUID(),
        accountId: owner.id,
        userId: owner.id,
        providerId: "credential",
        password: await hashPassword(owner.password),
      },
      {
        id: randomUUID(),
        accountId: withoutMembership.id,
        userId: withoutMembership.id,
        providerId: "credential",
        password: await hashPassword(withoutMembership.password),
      },
      {
        id: randomUUID(),
        accountId: coordinator.id,
        userId: coordinator.id,
        providerId: "credential",
        password: await hashPassword(coordinator.password),
      },
    ]);
    await db.insert(organization).values({
      country: "DE",
      id: owner.organizationId,
      name: owner.name,
      slug: owner.organizationId,
      createdAt: now,
    });
    await db.insert(member).values({
      id: randomUUID(),
      userId: owner.id,
      organizationId: owner.organizationId,
      role: ORGANIZATION_ROLES.OrganizationOwner,
      createdAt: now,
    });
    await db.insert(member).values({
      id: randomUUID(),
      userId: coordinator.id,
      organizationId: owner.organizationId,
      role: ORGANIZATION_ROLES.ProjectCoordinator,
      createdAt: now,
    });
  });

  test.afterAll(async () => {
    await db
      .delete(organization)
      .where(eq(organization.id, owner.organizationId));
    await db
      .delete(user)
      .where(inArray(user.id, [owner.id, withoutMembership.id, coordinator.id]));
  });

  test("edits settings and opens the Team tab", async ({ page }) => {
    await openDestination(page);
    const input = page.getByTestId("spa-organization-name");
    const save = page.getByTestId("spa-save-organization-settings");
    await expect(input).toHaveValue(owner.name);
    await expect(save).toBeDisabled();

    const renamed = `${owner.name} Updated`;
    await input.fill(renamed);
    await expect(save).toBeEnabled();
    await save.click();
    await expect(page.getByTestId("spa-notification")).toBeVisible();
    await expect(save).toBeDisabled();
    await expect(input).toHaveValue(renamed);
    await expect
      .poll(async () => {
        const current = await db.query.organization.findFirst({
          where: eq(organization.id, owner.organizationId),
        });
        return current?.name;
      })
      .toBe(renamed);

    await page.getByTestId("spa-organization-tab-team").click();
    await expect(page.getByTestId("spa-organization-team")).toBeVisible();
    await expect(page.getByTestId("spa-staff-tab-members")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(page.locator('[data-testid^="spa-staff-member-"]')).toHaveCount(
      2,
    );
    await expect(page.getByTestId("spa-open-staff-invitation")).toBeVisible();
  });

  test("invites and cancels an Organization Invitation", async ({ page }) => {
    const recipient = process.env.EMAIL_TEST_RECIPIENT;
    if (!recipient) throw new Error("EMAIL_TEST_RECIPIENT required");
    registerPrivateValues(recipient);
    await openDestination(page);
    await page.getByTestId("spa-organization-tab-team").click();
    await page.getByTestId("spa-staff-tab-invitations").click();
    await page.getByTestId("spa-open-staff-invitation").click();
    await page.getByTestId("spa-staff-invite-email").fill(recipient);
    await page.getByTestId("spa-send-staff-invitation").click();
    await expect(page.getByTestId("spa-staff-invite")).toBeHidden();

    await expect
      .poll(async () => {
        const row = await db.query.invitation.findFirst({
          where: and(
            eq(invitation.organizationId, owner.organizationId),
            eq(invitation.email, recipient),
          ),
        });
        return row?.status;
      })
      .toBe("pending");
    const created = await db.query.invitation.findFirst({
      where: and(
        eq(invitation.organizationId, owner.organizationId),
        eq(invitation.email, recipient),
      ),
    });
    if (!created) throw new Error("Run-owned Organization Invitation missing");

    const row = page.getByTestId(`spa-staff-invitation-${created.id}`);
    await expect(row).toBeVisible();
    await page.getByTestId(`spa-cancel-staff-invitation-${created.id}`).click();
    await page.getByTestId("confirm-dialog-execute").click();
    await expect
      .poll(async () => {
        const current = await db.query.invitation.findFirst({
          where: eq(invitation.id, created.id),
        });
        return current?.status;
      })
      .not.toBe("pending");
    await expect(row).toHaveCount(0);
  });

  test("renders no Organization data on direct entry without membership", async ({
    page,
  }) => {
    await signIn(page, withoutMembership.email, withoutMembership.password);
    await page.goto("/en-GB/app/organization");

    await expect(page.locator('[data-shell-region="work"]')).toBeVisible();
    await expect(page.getByTestId("spa-organization")).toHaveCount(0);
    await expect(page.getByTestId("spa-organization-settings")).toHaveCount(0);
    await expect(page.getByTestId("spa-open-staff-invitation")).toHaveCount(0);
    await expect(page.getByTestId("destination-organization")).toHaveCount(0);
  });

  test("explains the restricted Organization view to non-managers", async ({
    page,
  }) => {
    await signIn(page, coordinator.email, coordinator.password);
    await page.goto("/en-GB/app/organization");

    await expect(page.getByTestId("spa-organization-restricted")).toBeVisible();
    await expect(
      page
        .getByTestId("spa-organization-restricted")
        .getByRole("heading", { level: 2 }),
    ).toBeVisible();
    await expect(page.getByTestId("spa-organization")).toHaveCount(0);
    await expect(page.getByTestId("spa-organization-settings")).toHaveCount(0);
    await expect(page.getByTestId("spa-open-staff-invitation")).toHaveCount(0);
  });
});
