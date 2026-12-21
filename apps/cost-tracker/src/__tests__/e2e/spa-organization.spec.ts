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
import type { Page } from "@playwright/test";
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
        await expect(
          strip.locator('[data-slot="tabs-indicator"][data-visible]'),
        ).toHaveCount(1);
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

  test("keyboard opener waits for hydration and opens the shell panel", async ({
    page,
  }) => {
    await signIn(page, owner.email, owner.password);
    const scripts = Promise.withResolvers<void>();
    await page.route("**/_next/static/**/*.js*", async (route) => {
      await scripts.promise;
      await route.continue().catch(() => {});
    });
    try {
      await page.goto("/en-GB/app/organization", { waitUntil: "commit" });
      const opener = page.getByTestId("spa-edit-organization");
      const root = page.locator('[data-shell="workspace"]');
      const panel = page.locator('[data-shell-panel="workspace"]');
      await expect(opener).toBeVisible();
      await expect(opener).toBeDisabled();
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
    await expect(page.locator('[data-testid^="spa-staff-member-"]')).toHaveCount(
      2,
    );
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
          await route.continue().catch(() => {});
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

  test("invites and cancels an Organization Invitation", async ({ page }) => {
    const recipient = process.env.EMAIL_TEST_RECIPIENT;
    if (!recipient) throw new Error("EMAIL_TEST_RECIPIENT required");
    registerPrivateValues(recipient);
    await openDestination(page);
    await page.getByTestId("spa-organization-tab-team").click();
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
    await expect(page.getByTestId("spa-edit-organization")).toHaveCount(0);
    await expect(page.getByTestId("spa-organization-saved-name")).toHaveCount(0);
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
    await expect(page.getByTestId("spa-edit-organization")).toHaveCount(0);
    await expect(page.getByTestId("spa-organization-saved-name")).toHaveCount(0);
    await expect(page.getByTestId("spa-open-staff-invitation")).toHaveCount(0);
  });
});
