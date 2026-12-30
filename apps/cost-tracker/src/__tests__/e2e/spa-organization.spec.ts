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
import { NextIntlClientProvider } from "@greendex/i18n/client";
import type { Locator, Page } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import { and, eq, inArray } from "drizzle-orm";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { jsx } from "react/jsx-runtime";

import { OrganizationDestinationShapeSkeleton } from "@/features/organizations/components/spa/organization-destination-skeleton";
import organizationMessages from "@/messages/en-GB/organizations.json" with { type: "json" };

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
  membershipId: randomUUID(),
  membershipCreatedAt: new Date("2026-02-13T12:00:00.000Z"),
  email: `spa-organization-coordinator-${suffix}@example.invalid`,
  password: randomUUID(),
};
registerPrivateValues(owner.password, withoutMembership.password);
registerPrivateValues(coordinator.password);

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  await expect(page.locator("h1[data-focus-ready='true']")).toBeVisible();
  await page.getByTestId("email").fill(email);
  await page.getByTestId("password").fill(password);
  await page.getByTestId("auth-submit").click();
  await page.waitForURL(/\/app|\/projects/);
}

async function expectAlignedDate(date: Locator) {
  await expect(date).toHaveCSS("font-variant-numeric", "tabular-nums");
  await expect(date).toHaveCSS("white-space", "nowrap");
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
      id: coordinator.membershipId,
      userId: coordinator.id,
      organizationId: owner.organizationId,
      role: `${ORGANIZATION_ROLES.ProjectCoordinator},${ORGANIZATION_ROLES.Participant}`,
      createdAt: coordinator.membershipCreatedAt,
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

  test("the Organization tab strip has no vertical scroll range", async ({
    page,
  }) => {
    await openDestination(page);
    const strip = page.getByTestId("spa-organization-tab-overview").locator("..");
    const opener = page.getByTestId("spa-edit-organization");
    const selected = page.getByTestId("spa-organization-tab-overview");
    for (const width of [1280, 320]) {
      await page.setViewportSize({ width, height: 800 });
      for (const open of [false, true]) {
        if (open) await opener.click();
        await expect
          .poll(() =>
            strip.evaluate(
              (element) => element.scrollHeight - element.clientHeight,
            ),
          )
          .toBe(0);
        const indicator = strip.locator(
          '[data-slot="tabs-indicator"][data-visible]',
        );
        await expect(indicator).toHaveCount(1);
        await expect(indicator).toHaveCSS("bottom", "0px");
        await expect(selected).toHaveAttribute("aria-selected", "true");
        if (open) await page.getByTestId("shell-panel-close").click();
      }
    }
    await strip.evaluate((element) => {
      element.style.maxWidth = "80px";
    });
    expect(
      await strip.evaluate(
        (element) => element.scrollWidth > element.clientWidth,
      ),
    ).toBe(true);
    await selected.focus();
    await page.keyboard.press("ArrowRight");
    const team = page.getByTestId("spa-organization-tab-team");
    await expect(team).toBeFocused();
    await expect(team).toHaveCSS("outline-style", "solid");
    await expect
      .poll(() => strip.evaluate((element) => element.scrollLeft))
      .toBeGreaterThan(0);
  });

  test("the loading Organization strip has no vertical scroll range", async ({
    page,
  }) => {
    await openDestination(page);
    await expect(page.getByTestId("spa-edit-organization")).toBeEnabled();
    const html = renderToStaticMarkup(
      jsx(NextIntlClientProvider, {
        locale: "en-GB",
        timeZone: "UTC",
        messages: organizationMessages,
        children: createElement(OrganizationDestinationShapeSkeleton),
      } satisfies ComponentProps<typeof NextIntlClientProvider>),
    );
    // Mount the real fallback markup in the work region so it can be measured
    // in both pane states without relying on the duration of a streamed load.
    const work = page.locator('[data-shell-region="work"]');
    await work.evaluate((element, markup) => {
      element.insertAdjacentHTML("beforeend", markup);
    }, html);
    const root = page.locator('[data-shell="workspace"]');
    const strip = work.getByTestId("spa-organization-loading-strip");
    for (const width of [1280, 320]) {
      await page.setViewportSize({ width, height: 800 });
      for (const open of [false, true]) {
        if (open) await page.getByTestId("spa-edit-organization").click();
        await expect(root).toHaveAttribute(
          "data-panel",
          open ? "open" : "closed",
        );
        // The narrow pane hides the work region visually without removing its layout.
        const { width, height, verticalRange } = await strip.evaluate(
          (element) => ({
            width: element.clientWidth,
            height: element.clientHeight,
            verticalRange: element.scrollHeight - element.clientHeight,
          }),
        );
        expect(width).toBeGreaterThan(0);
        expect(height).toBeGreaterThan(0);
        expect(verticalRange).toBe(0);
        if (open) await page.getByTestId("shell-panel-close").click();
      }
    }
  });

  test("the editor uses shell controls and restores focus on narrow screens", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await openDestination(page);
    const opener = page.getByTestId("spa-edit-organization");
    await opener.click();
    const panel = page.locator('[data-shell-panel="workspace"]');
    await expect(panel).toBeFocused();
    const resize = panel.getByRole("separator");
    const initialWidth = Number(await resize.getAttribute("aria-valuenow"));
    await resize.focus();
    await page.keyboard.press("ArrowLeft");
    await expect(resize).toHaveAttribute(
      "aria-valuenow",
      String(initialWidth + 20),
    );
    await page.getByTestId("shell-panel-expand").click();
    await expect(page.getByTestId("shell-panel-expand")).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await page.getByTestId("shell-panel-expand").click();
    await page.getByTestId("shell-panel-close").click();
    await expect(opener).toBeFocused();
    await page.reload();
    await expect(panel).toBeHidden();
    await opener.click();
    await expect(resize).toHaveAttribute(
      "aria-valuenow",
      String(initialWidth + 20),
    );
    await page.getByTestId("shell-panel-close").click();
    await page.setViewportSize({ width: 320, height: 800 });
    await opener.click();
    await expect(panel).toBeVisible();
    await expect(page.getByTestId("spa-organization-name")).toBeVisible();
    await page.getByTestId("shell-panel-close").click();
    await expect(opener).toBeFocused();
    await page.setViewportSize({ width: 1280, height: 800 });
    await opener.click();
    await page.getByTestId("spa-organization-tab-team").click();
    await expect(opener).toHaveCount(0);
    await page.getByTestId("shell-panel-close").click();
    await expect(page.locator('[data-shell-region="work"]')).toBeFocused();
  });

  test("keyboard opener and tabs wait for hydration before accepting input", async ({
    page,
  }) => {
    await signIn(page, owner.email, owner.password);
    const scripts = Promise.withResolvers<void>();
    await page.route("**/_next/static/**/*.js*", async (route) => {
      await scripts.promise;
      await route.continue();
    });
    try {
      await page.goto("/en-GB/app/organization", { waitUntil: "commit" });
      const opener = page.getByTestId("spa-edit-organization");
      const overview = page.getByTestId("spa-organization-tab-overview");
      const team = page.getByTestId("spa-organization-tab-team");
      const root = page.locator('[data-shell="workspace"]');
      const panel = page.locator('[data-shell-panel="workspace"]');
      await expect(opener).toBeVisible();
      await expect(opener).toBeDisabled();
      await expect(overview).toBeDisabled();
      await expect(team).toBeDisabled();
      await opener.focus();
      await expect(opener).not.toBeFocused();
      await page.keyboard.press("Enter");
      await expect(root).toHaveAttribute("data-panel", "closed");
      scripts.resolve();
      await expect(opener).toBeEnabled();
      await opener.focus();
      await expect(opener).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(root).toHaveAttribute("data-panel", "open");
      await expect(panel).toBeVisible();
      await expect(panel.getByTestId("spa-organization-name")).toBeVisible();
      await expect(team).toBeEnabled();
      await team.focus();
      await page.keyboard.press("Enter");
      await expect(team).toHaveAttribute("aria-selected", "true");
    } finally {
      scripts.resolve();
    }
  });

  test("edits settings and opens the Team tab", async ({ page }) => {
    await openDestination(page);
    const savedName = page.getByTestId("spa-organization-saved-name");
    const opener = page.getByTestId("spa-edit-organization");
    const panel = page.locator('[data-shell-panel="workspace"]');
    const input = page.getByTestId("spa-organization-name");
    const save = page.getByTestId("spa-save-organization-settings");
    await expect(savedName).toBeVisible();
    await expect(savedName).toHaveAttribute("data-value", owner.name);
    await expect(
      page.getByTestId("spa-organization-saved-country"),
    ).toHaveAttribute("data-value", "DE");
    await expect(input).toHaveCount(0);
    await expect(opener).toBeEnabled();
    await opener.focus();
    await page.keyboard.press("Enter");
    await expect(panel).toBeVisible();
    await expect(input).toHaveValue(owner.name);
    await expect(save).toBeDisabled();

    const renamed = `${owner.name} Updated`;
    await input.fill(renamed);
    await expect(savedName).toHaveAttribute("data-value", owner.name);
    await expect(save).toBeEnabled();
    await save.click();
    await expect(page.getByTestId("spa-notification")).toBeVisible();
    await expect(save).toBeDisabled();
    await expect(savedName).toBeVisible();
    await expect(savedName).toHaveAttribute("data-value", renamed);
    await page.getByTestId("shell-panel-close").click();
    await expect(opener).toBeFocused();
    await expect(input).toHaveCount(0);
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
    const team = page.getByTestId("spa-organization-team");
    await expect(team.getByRole("tablist")).toHaveCount(0);
    await expect(team.getByTestId("spa-staff-members")).toBeVisible();
    await expect(team.getByTestId("spa-staff-invitations")).toBeVisible();
    await expect(
      team.getByTestId("spa-staff-members").getByRole("listitem"),
    ).toHaveCount(2);
    const membership = team.getByTestId(
      `spa-staff-member-${coordinator.membershipId}`,
    );
    await expect(
      membership.getByTestId(`spa-member-name-${coordinator.membershipId}`),
    ).toBeVisible();
    await expect(
      membership.getByTestId(`spa-member-email-${coordinator.membershipId}`),
    ).toBeVisible();
    await expect(
      membership.getByTestId("spa-staff-role-coordinator"),
    ).toBeVisible();
    await expect(
      membership.getByTestId("spa-staff-role-participant"),
    ).toBeVisible();
    await expect(membership.locator("time")).toHaveAttribute(
      "datetime",
      coordinator.membershipCreatedAt.toISOString(),
    );
    await expectAlignedDate(membership.locator("time"));
    await expect(page.getByTestId("spa-open-staff-invitation")).toBeVisible();
  });

  test("keeps saved facts after a rejected edit and discards a closed draft", async ({
    page,
  }) => {
    await openDestination(page);
    const saved = page.getByTestId("spa-organization-saved-name");
    const original = await saved.getAttribute("data-value");
    await expect(saved).toBeVisible();
    await page.getByTestId("spa-edit-organization").click();
    const input = page.getByTestId("spa-organization-name");
    await input.fill(`${owner.name} Rejected`);
    await page.route("**/api/rpc/organizations/updateSettings", (route) =>
      route.fulfill({ status: 500, json: {} }),
    );
    await page.getByTestId("spa-save-organization-settings").click();
    await expect(page.getByTestId("spa-notification")).toBeVisible();
    await expect(saved).toHaveAttribute("data-value", original!);
    await expect(input).toHaveValue(`${owner.name} Rejected`);
    await page.getByTestId("shell-panel-close").click();
    await page.getByTestId("spa-edit-organization").click();
    await expect(input).toHaveValue(original!);
  });

  test("clears the editor when switching Organizations", async ({ page }) => {
    await openDestination(page);
    const second = { id: randomUUID(), name: `Second ${suffix}` };
    await db.insert(organization).values({
      id: second.id,
      name: second.name,
      country: "FR",
      slug: second.id,
      createdAt: new Date(),
    });
    await db.insert(member).values({
      id: randomUUID(),
      userId: owner.id,
      organizationId: second.id,
      role: ORGANIZATION_ROLES.OrganizationOwner,
      createdAt: new Date(),
    });
    const held = Promise.withResolvers<void>();
    try {
      await page.reload();
      await page.getByTestId("spa-edit-organization").click();
      await page.getByTestId("spa-organization-name").fill(`${owner.name} Draft`);
      const started = Promise.withResolvers<void>();
      await page.route(
        "**/api/rpc/organizations/updateSettings",
        async (route) => {
          started.resolve();
          await held.promise;
          await route.continue();
        },
      );
      await page.getByTestId("spa-save-organization-settings").click();
      await started.promise;
      await page.getByTestId("spa-organization-switcher").click();
      await Promise.all([
        page.waitForEvent(
          "framenavigated",
          (frame) => frame === page.mainFrame(),
        ),
        page.getByTestId(`spa-switch-organization-${second.id}`).click(),
      ]);
      held.resolve();
      await expect(
        page.getByTestId("spa-organization-saved-name"),
      ).toHaveAttribute("data-value", second.name);
      await expect(page.getByTestId("spa-organization-saved-name")).toBeVisible();
      await expect(page.getByTestId("spa-organization-name")).toHaveCount(0);
      await page.getByTestId("spa-edit-organization").click();
      await expect(page.getByTestId("spa-organization-name")).toHaveValue(
        second.name,
      );
      const first = await db.query.organization.findFirst({
        where: eq(organization.id, owner.organizationId),
      });
      expect(first?.name).not.toBe(`${owner.name} Draft`);
    } finally {
      held.resolve();
      await db.delete(organization).where(eq(organization.id, second.id));
    }
  });

  test("leaving the destination clears the editor without changing other panel preferences", async ({
    page,
    context,
  }) => {
    await openDestination(page);
    const partnersPreference = {
      name: "shell_panel_partners",
      value: "1:480:0:1",
      url: new URL(page.url()).origin,
    };
    await context.addCookies([partnersPreference]);
    await page.getByTestId("spa-edit-organization").click();
    await page
      .getByTestId("spa-organization-name")
      .fill(`${owner.name} Abandoned`);
    await page.getByTestId("destination-partners").click();
    await expect(page).toHaveURL(/\/app\/partners/);
    await page.getByTestId("destination-organization").click();
    await expect(page.getByTestId("spa-organization-name")).toHaveCount(0);
    await page.getByTestId("spa-edit-organization").click();
    await expect(page.getByTestId("spa-organization-name")).not.toHaveValue(
      `${owner.name} Abandoned`,
    );
    expect(
      (await context.cookies()).find(
        ({ name }) => name === "shell_panel_partners",
      )?.value,
    ).toBe(partnersPreference.value);
  });

  test("invites and cancels in the shell pane, including narrow layout and confirmation dismissal", async ({
    page,
  }) => {
    const recipient = process.env.EMAIL_TEST_RECIPIENT;
    if (!recipient) throw new Error("EMAIL_TEST_RECIPIENT required");
    registerPrivateValues(recipient);
    await openDestination(page);
    await page.getByTestId("spa-organization-tab-team").click();
    const work = page.locator('[data-shell-region="work"]');
    const panel = page.locator('[data-shell-panel="workspace"]');
    const opener = work.getByTestId("spa-open-staff-invitation");
    const email = panel.getByTestId("spa-staff-invite-email");
    const count = work.getByTestId("spa-staff-invitation-count");
    await expect(count).toHaveAttribute("data-count", "0");
    await expect(work.getByTestId("spa-staff-invitations-empty")).toBeVisible();
    await expect(opener).toBeEnabled();
    await opener.focus();
    await page.keyboard.press("Enter");
    await expect(panel).toBeFocused();
    await expect(email).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(work.getByTestId("spa-staff-invite-email")).toHaveCount(0);
    await email.fill(recipient);
    await page.getByTestId("shell-panel-close").click();
    await expect(opener).toBeFocused();

    await page.setViewportSize({ width: 320, height: 800 });
    await opener.click();
    await expect(email).toBeVisible();
    await expect(email).toHaveValue("");
    await email.fill(recipient);
    await panel.getByTestId("spa-send-staff-invitation").click();
    await expect(panel.getByTestId("spa-staff-invite")).toHaveCount(0);
    await expect(opener).toBeFocused();
    await expect(count).toHaveAttribute("data-count", "1");

    const created = await db.query.invitation.findFirst({
      where: and(
        eq(invitation.organizationId, owner.organizationId),
        eq(invitation.email, recipient),
      ),
    });
    if (!created) throw new Error("Run-owned Organization Invitation missing");
    expect(created.status).toBe("pending");
    const invitationStatus = async () =>
      (
        await db.query.invitation.findFirst({
          where: eq(invitation.id, created.id),
        })
      )?.status;
    const row = work.getByTestId(`spa-staff-invitation-${created.id}`);
    await expect(row.getByTestId("spa-staff-role-admin")).toBeVisible();
    await expect(row.locator("time").nth(0)).toHaveAttribute(
      "datetime",
      created.createdAt.toISOString(),
    );
    await expect(row.locator("time").nth(1)).toHaveAttribute(
      "datetime",
      created.expiresAt.toISOString(),
    );
    await expect(
      work.getByTestId(`spa-cancel-staff-invitation-${created.id}`),
    ).toHaveCount(0);
    const manage = row.getByTestId(`spa-manage-staff-invitation-${created.id}`);
    await manage.click();
    await expect(
      panel.getByTestId(`spa-managed-invitation-email-${created.id}`),
    ).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    const cancel = panel.getByTestId(`spa-cancel-staff-invitation-${created.id}`);
    await cancel.click();
    const confirmation = page.getByRole("dialog");
    await expect(confirmation).toBeVisible();
    await expect(panel.getByRole("dialog")).toHaveCount(0);
    await expect(confirmation.getByTestId("confirm-dialog-cancel")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(confirmation).toHaveCount(0);
    await expect(cancel).toBeFocused();
    expect(await invitationStatus()).toBe("pending");
    await expect(count).toHaveAttribute("data-count", "1");

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByTestId("shell-panel-close").click();
    await expect(manage).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(cancel).toBeVisible();
    await cancel.click();
    await confirmation.getByTestId("confirm-dialog-execute").click();
    await expect(row).toHaveCount(0);
    await expect(count).toHaveAttribute("data-count", "0");
    await expect(work.getByTestId("spa-staff-invitations-empty")).toBeVisible();
    await expect(
      panel.getByTestId("spa-staff-invitation-management"),
    ).toHaveCount(0);
    await expect(work).toBeFocused();
    expect(await invitationStatus()).toBe("canceled");
  });

  test("switching Organizations clears invitation drafts and targets while cancellation is in flight", async ({
    page,
  }) => {
    await openDestination(page);
    const second = { id: randomUUID(), name: `Second ${suffix}` };
    const firstInvitation = randomUUID();
    const secondInvitation = randomUUID();
    const now = new Date();
    await db.insert(organization).values({
      id: second.id,
      name: second.name,
      country: "FR",
      slug: second.id,
      createdAt: now,
    });
    const held = Promise.withResolvers<void>();
    try {
      await db.insert(member).values({
        id: randomUUID(),
        userId: owner.id,
        organizationId: second.id,
        role: ORGANIZATION_ROLES.OrganizationOwner,
        createdAt: now,
      });
      await db.insert(invitation).values([
        {
          id: firstInvitation,
          organizationId: owner.organizationId,
          email: `first-${suffix}@example.invalid`,
          role: ORGANIZATION_ROLES.OrganizationAdmin,
          expiresAt: new Date(now.getTime() + 86_400_000),
          inviterId: owner.id,
        },
        {
          id: secondInvitation,
          organizationId: second.id,
          email: `second-${suffix}@example.invalid`,
          role: ORGANIZATION_ROLES.OrganizationAdmin,
          expiresAt: new Date(now.getTime() + 86_400_000),
          inviterId: owner.id,
        },
      ]);
      await page.reload();
      await page.getByTestId("spa-organization-tab-team").click();
      const invite = page.getByTestId("spa-open-staff-invitation");
      const email = page.getByTestId("spa-staff-invite-email");
      await invite.click();
      await email.fill(`draft-${suffix}@example.invalid`);
      await page
        .getByTestId(`spa-manage-staff-invitation-${firstInvitation}`)
        .click();
      const cancel = page.getByTestId(
        `spa-cancel-staff-invitation-${firstInvitation}`,
      );
      await expect(cancel).toBeVisible();
      const started = Promise.withResolvers<void>();
      await page.route(
        "**/api/rpc/organizations/cancelInvitation",
        async (route) => {
          started.resolve();
          await held.promise;
          await route.continue();
        },
      );
      await cancel.click();
      await page
        .getByRole("dialog")
        .getByTestId("confirm-dialog-execute")
        .click();
      await started.promise;
      await expect(cancel).toBeDisabled();
      await page.getByTestId("spa-organization-switcher").click();
      await Promise.all([
        page.waitForEvent(
          "framenavigated",
          (frame) => frame === page.mainFrame(),
        ),
        page.getByTestId(`spa-switch-organization-${second.id}`).click(),
      ]);
      held.resolve();
      await expect(
        page.getByTestId("spa-organization-saved-name"),
      ).toHaveAttribute("data-value", second.name);
      await expect(
        page.getByTestId("spa-staff-invitation-management"),
      ).toHaveCount(0);
      await page.getByTestId("spa-organization-tab-team").click();
      await expect(
        page.getByTestId(`spa-staff-invitation-${secondInvitation}`),
      ).toBeVisible();
      await expect(
        page.getByTestId(`spa-staff-invitation-${firstInvitation}`),
      ).toHaveCount(0);
      await expect(
        page.getByTestId("spa-staff-invitation-count"),
      ).toHaveAttribute("data-count", "1");
      await expect(page.getByTestId("spa-notification")).toHaveCount(0);
      await invite.click();
      await expect(email).toHaveValue("");
      const old = await db.query.invitation.findFirst({
        where: eq(invitation.id, firstInvitation),
      });
      expect(old?.status).toBe("pending");
    } finally {
      held.resolve();
      await db
        .delete(invitation)
        .where(
          and(
            eq(invitation.id, firstInvitation),
            eq(invitation.organizationId, owner.organizationId),
          ),
        );
      await db.delete(organization).where(eq(organization.id, second.id));
    }
  });

  test("confirms cancellation separately from the failed invitation refresh", async ({
    page,
  }) => {
    const invitationId = randomUUID();
    await db.insert(invitation).values({
      id: invitationId,
      organizationId: owner.organizationId,
      email: `refresh-${suffix}@example.invalid`,
      role: ORGANIZATION_ROLES.OrganizationAdmin,
      expiresAt: new Date(Date.now() + 86_400_000),
      inviterId: owner.id,
    });
    try {
      await openDestination(page);
      await page.getByTestId("spa-organization-tab-team").click();
      const opener = page.getByTestId(
        `spa-manage-staff-invitation-${invitationId}`,
      );
      const cancel = page.getByTestId(
        `spa-cancel-staff-invitation-${invitationId}`,
      );
      const count = page.getByTestId("spa-staff-invitation-count");
      const dates = page
        .getByTestId(`spa-staff-invitation-${invitationId}`)
        .locator("time");
      await expectAlignedDate(dates.nth(0));
      await expectAlignedDate(dates.nth(1));
      await opener.click();
      const verifiedCount = await count.getAttribute("data-count");
      await page.route(
        "**/api/rpc/organizations/listPendingInvitations*",
        (route) => route.fulfill({ status: 500, json: {} }),
      );
      await cancel.click();
      await page.getByTestId("confirm-dialog-execute").click();
      await expect(
        page.locator(
          '[data-testid="spa-notification"][data-notification-type="success"]',
        ),
      ).toHaveCount(1);
      await expect(
        page.locator(
          '[data-testid="spa-notification"][data-notification-type="error"]',
        ),
      ).toHaveCount(1);
      await expect(count).toHaveAttribute("data-count", verifiedCount!);
      await expect(cancel).toBeDisabled();
      await expect(opener).toBeDisabled();
      expect(
        (
          await db.query.invitation.findFirst({
            where: eq(invitation.id, invitationId),
          })
        )?.status,
      ).toBe("canceled");
    } finally {
      await db.delete(invitation).where(eq(invitation.id, invitationId));
    }
  });

  test("edits a Membership and confirms its removal from the shared pane", async ({
    page,
  }) => {
    const membershipId = randomUUID();
    const initialRole = `${ORGANIZATION_ROLES.ProjectCoordinator},${ORGANIZATION_ROLES.Participant}`;
    await db.insert(member).values({
      id: membershipId,
      organizationId: owner.organizationId,
      userId: withoutMembership.id,
      role: initialRole,
      createdAt: new Date(),
    });
    const currentMembership = () =>
      db.query.member.findFirst({ where: eq(member.id, membershipId) });
    const release = Promise.withResolvers<void>();
    try {
      await openDestination(page);
      await page.getByTestId("spa-organization-tab-team").click();
      const work = page.locator('[data-shell-region="work"]');
      const panel = page.locator('[data-shell-panel="workspace"]');
      const row = work.getByTestId(`spa-staff-member-${membershipId}`);
      const manage = row.getByTestId(`spa-manage-member-${membershipId}`);
      const save = panel.getByTestId("spa-save-member-roles");
      const remove = panel.getByTestId("spa-remove-membership");
      await expect(manage).toBeEnabled();
      await manage.focus();
      await page.keyboard.press("Enter");
      await expect(panel).toBeFocused();
      await expect(
        panel.getByTestId(`spa-managed-member-email-${membershipId}`),
      ).toBeVisible();
      await expect(work.getByTestId("spa-save-member-roles")).toHaveCount(0);
      await expect(work.getByTestId("spa-remove-membership")).toHaveCount(0);
      await expect(save).toBeDisabled();
      await expect(
        panel.getByTestId("spa-member-role-coordinator"),
      ).toBeChecked();
      await expect(
        panel.getByTestId("spa-member-role-participant"),
      ).toBeChecked();
      const admin = panel.getByTestId("spa-member-role-admin");
      await admin.focus();
      await page.keyboard.press("Space");
      await expect(admin).toBeChecked();
      await expect(row.getByTestId("spa-staff-role-admin")).toHaveCount(0);

      const started = Promise.withResolvers<void>();
      let writes = 0;
      const saveRoute = "**/api/rpc/organizations/updateMemberRoles";
      await page.route(saveRoute, async (route) => {
        writes++;
        started.resolve();
        await release.promise;
        await route.fulfill({ status: 500, json: {} });
      });
      await save.click();
      await started.promise;
      await expect(save).toBeDisabled();
      await expect(remove).toBeDisabled();
      await expect(row.getByTestId("spa-staff-role-admin")).toHaveCount(0);
      release.resolve();
      await expect(page.getByTestId("spa-notification")).toHaveAttribute(
        "data-notification-type",
        "error",
      );
      await expect(admin).toBeChecked();
      expect(writes).toBe(1);
      expect((await currentMembership())?.role).toBe(initialRole);
      await page.unroute(saveRoute);
      await save.click();
      await expect(row.getByTestId("spa-staff-role-admin")).toBeVisible();
      await expect(row.getByTestId("spa-staff-role-coordinator")).toBeVisible();
      await expect(row.getByTestId("spa-staff-role-participant")).toBeVisible();
      await expect(manage).toBeFocused();
      expect((await currentMembership())?.role.split(",").sort()).toEqual([
        "admin",
        "coordinator",
        "participant",
      ]);

      await page.setViewportSize({ width: 320, height: 800 });
      await manage.click();
      await expect(remove).toBeVisible();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await remove.click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toHaveCount(1);
      await expect(panel.getByRole("dialog")).toHaveCount(0);
      await expect(dialog.getByTestId("confirm-dialog-cancel")).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(remove).toBeFocused();
      expect(await currentMembership()).toBeDefined();
      await remove.click();
      await dialog.getByTestId("confirm-dialog-execute").click();
      await expect(row).toHaveCount(0);
      await expect(panel.getByTestId("spa-membership-management")).toHaveCount(0);
      await expect(work).toBeFocused();
      expect(await currentMembership()).toBeUndefined();
    } finally {
      release.resolve();
      await db.delete(member).where(eq(member.id, membershipId));
    }
  });

  test("switching Organizations clears a Membership target and an in-flight role draft", async ({
    page,
  }) => {
    await openDestination(page);
    const second = { id: randomUUID(), name: `Membership switch ${suffix}` };
    const otherOwnerId = randomUUID();
    const draftId = coordinator.membershipId;
    const held = Promise.withResolvers<void>();
    await db.insert(organization).values({
      id: second.id,
      name: second.name,
      country: "FR",
      slug: second.id,
      createdAt: new Date(),
    });
    try {
      await db.insert(member).values({
        id: otherOwnerId,
        userId: owner.id,
        organizationId: second.id,
        role: "owner",
        createdAt: new Date(),
      });
      await page.reload();
      await page.getByTestId("spa-organization-tab-team").click();
      await page.getByTestId(`spa-manage-member-${draftId}`).click();
      await page.getByTestId("spa-member-role-admin").click();
      const started = Promise.withResolvers<void>();
      await page.route(
        "**/api/rpc/organizations/updateMemberRoles",
        async (route) => {
          started.resolve();
          await held.promise;
          await route.continue();
        },
      );
      await page.getByTestId("spa-save-member-roles").click();
      await started.promise;
      await expect(page.getByTestId("spa-save-member-roles")).toBeDisabled();
      await page.getByTestId("spa-organization-switcher").click();
      await Promise.all([
        page.waitForEvent(
          "framenavigated",
          (frame) => frame === page.mainFrame(),
        ),
        page.getByTestId(`spa-switch-organization-${second.id}`).click(),
      ]);
      held.resolve();
      await expect(
        page.getByTestId("spa-organization-saved-name"),
      ).toHaveAttribute("data-value", second.name);
      await expect(page.getByTestId("spa-membership-management")).toHaveCount(0);
      await page.getByTestId("spa-organization-tab-team").click();
      await expect(
        page.getByTestId(`spa-staff-member-${otherOwnerId}`),
      ).toBeVisible();
      await expect(page.getByTestId(`spa-staff-member-${draftId}`)).toHaveCount(
        0,
      );
      await expect(page.getByTestId("spa-notification")).toHaveCount(0);
      await page.getByTestId(`spa-manage-member-${otherOwnerId}`).click();
      await expect(page.getByTestId("spa-member-role-owner")).toBeChecked();
      await expect(page.getByTestId("spa-member-role-owner")).toBeDisabled();
      await expect(page.getByTestId("spa-member-role-admin")).not.toBeChecked();
      await expect(page.getByTestId("spa-remove-membership")).toHaveCount(0);
      expect(
        (await db.query.member.findFirst({ where: eq(member.id, draftId) }))
          ?.role,
      ).toBe("coordinator,participant");
    } finally {
      held.resolve();
      await db.delete(organization).where(eq(organization.id, second.id));
    }
  });

  test("opens recovery without exposing Organization data on direct entry without membership", async ({
    page,
  }) => {
    await signIn(page, withoutMembership.email, withoutMembership.password);
    await page.goto("/en-GB/app/organization");

    await expect(page).toHaveURL(/\/en-GB\/projects\/?$/);
    await expect(page.getByTestId("no-organization-access")).toBeVisible();
    await expect(page.getByTestId("spa-organization")).toHaveCount(0);
    await expect(page.getByTestId("spa-organization-settings")).toHaveCount(0);
    await expect(page.getByTestId("spa-edit-organization")).toHaveCount(0);
    await expect(page.getByTestId("spa-organization-saved-name")).toHaveCount(0);
    await expect(page.getByTestId("spa-open-staff-invitation")).toHaveCount(0);
    await expect(page.getByTestId(/^spa-manage-member-/)).toHaveCount(0);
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
    await expect(page.getByTestId("spa-edit-organization")).toHaveCount(0);
    await expect(page.getByTestId("spa-organization-saved-name")).toHaveCount(0);
    await expect(page.getByTestId("spa-open-staff-invitation")).toHaveCount(0);
    await expect(page.getByTestId(/^spa-manage-member-/)).toHaveCount(0);
  });
});
