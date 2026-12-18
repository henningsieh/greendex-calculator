// @vitest-environment node

import { PassThrough } from "node:stream";

import { QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { renderToPipeableStream } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";

import { messages } from "@/__tests__/i18n";

const mocks = vi.hoisted(() => ({
  membership: vi.fn(),
  session: vi.fn(),
  membershipRole: vi.fn(),
  members: vi.fn(),
  invitations: vi.fn(),
  settings: vi.fn(),
  getQueryClient: vi.fn(),
}));

vi.mock("@greendex/i18n/server", async () => ({
  getTranslations: (await import("@/__tests__/i18n")).getTranslations,
}));
vi.mock("@/lib/session", () => ({
  hasOrganizationMembership: mocks.membership,
  getSession: mocks.session,
}));
vi.mock("@/features/organizations/access", () => ({
  resolveActiveMembershipRole: mocks.membershipRole,
}));
vi.mock("@/lib/i18n/routing", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/orpc/orpc", () => ({
  orpc: { organizations: {} },
  orpcQuery: {
    organizations: {
      listMembers: {
        queryOptions: () => ({ queryKey: ["members"], queryFn: mocks.members }),
      },
      listPendingInvitations: {
        queryOptions: () => ({
          queryKey: ["invitations"],
          queryFn: mocks.invitations,
        }),
      },
      getSettings: {
        queryOptions: () => ({ queryKey: ["settings"], queryFn: mocks.settings }),
      },
      inviteMember: {
        mutationOptions: (options: object) => ({
          ...options,
          mutationKey: ["invite-member"],
        }),
      },
      updateSettings: {
        mutationOptions: (options: object) => ({
          ...options,
          mutationKey: ["update-settings"],
        }),
      },
    },
  },
}));
vi.mock("@/lib/tanstack-react-query/hydration", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/lib/tanstack-react-query/hydration")
  >()),
  getQueryClient: mocks.getQueryClient,
}));

import OrganizationPage, {
  OrganizationTeamPage,
} from "@/features/organizations/components/organization-page";
import { createQueryClient } from "@/lib/tanstack-react-query/client";

const roster = {
  members: [
    {
      organizationId: "org-1",
      id: "staff-1",
      userId: "another-user",
      name: "Example Staff",
      email: "staff@example.org",
      role: "owner",
      createdAt: "2026-01-01T00:00:00.000Z",
    },
  ],
};
const pending = {
  invitations: [
    {
      organizationId: "org-1",
      id: "invite-1",
      email: "invite@example.org",
      role: "admin",
      expiresAt: "2026-02-01T00:00:00.000Z",
      createdAt: "2026-01-01T00:00:00.000Z",
    },
  ],
};
const settings = { id: "org-1", name: "Example Organization", country: "DE" };

function stream(Page: typeof OrganizationPage) {
  const destination = new PassThrough();
  let html = "";
  destination.setEncoding("utf8");
  destination.on("data", (chunk: string) => {
    html += chunk;
  });
  const errors: unknown[] = [];
  const complete = new Promise<void>((resolve) => destination.on("end", resolve));
  const { pipe } = renderToPipeableStream(
    <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="UTC">
      <QueryClientProvider client={createQueryClient()}>
        <Page />
      </QueryClientProvider>
    </NextIntlClientProvider>,
    {
      onShellReady: () => pipe(destination),
      onError: (error) => {
        errors.push(error);
      },
    },
  );
  return { html: () => html, complete, errors };
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.membership.mockResolvedValue(true);
  mocks.session.mockResolvedValue({
    session: { activeOrganizationId: "org-1" },
  });
  // Use the application's serializer on both sides of HydrateClient.
  mocks.getQueryClient.mockReturnValue(createQueryClient());
});

it.each([OrganizationPage, OrganizationTeamPage])(
  "leaves Organization recovery in place without an active Membership",
  async (Page) => {
    mocks.membership.mockResolvedValue(false);
    await expect(Page()).resolves.toBeNull();
  },
);

it.each(["action", "body"])(
  "renders the Team heading before either sibling when the %s resolves first",
  async (first) => {
    const actor = Promise.withResolvers<string>();
    const members = Promise.withResolvers<typeof roster>();
    const invitations = Promise.withResolvers<typeof pending>();
    mocks.membershipRole.mockReturnValue(actor.promise);
    mocks.members.mockReturnValue(members.promise);
    mocks.invitations.mockReturnValue(invitations.promise);

    const team = stream(OrganizationTeamPage);
    try {
      await expect
        .poll(team.html)
        .toContain('data-testid="protected-page-header"');
      expect(team.html().match(/<h1\b/g)).toHaveLength(1);
      expect(team.html()).toContain('data-testid="protected-page-body"');
      expect(team.html()).toContain('data-slot="skeleton"');
      expect(team.html()).not.toContain('data-testid="staff-members"');
      expect(team.html()).not.toContain('data-testid="open-staff-invitation"');

      if (first === "action") {
        actor.resolve("admin,participant");
        await expect
          .poll(team.html)
          .toContain('data-testid="open-staff-invitation"');
        expect(team.html()).not.toContain('data-testid="staff-members"');
      } else {
        members.resolve(roster);
        await expect.poll(() => mocks.invitations.mock.calls.length).toBe(1);
        expect(team.html()).not.toContain('data-testid="staff-members"');
        invitations.resolve(pending);
        await expect
          .poll(team.html)
          .toContain('data-testid="staff-member-staff-1"');
        expect(team.html()).toMatch(
          /data-testid="staff-invitation-count"[^>]*data-count="1"/,
        );
        expect(team.html()).not.toContain('data-testid="open-staff-invitation"');
      }
    } finally {
      actor.resolve("admin,participant");
      members.resolve(roster);
      invitations.resolve(pending);
      await team.complete;
    }
    expect(team.errors).toEqual([]);
    expect(team.html()).toContain('data-testid="open-staff-invitation"');
    expect(team.html()).toContain('data-testid="staff-member-staff-1"');
    expect(mocks.members).toHaveBeenCalledOnce();
    expect(mocks.invitations).toHaveBeenCalledOnce();
  },
);

it("streams Settings before its read without fetching Team data", async () => {
  const data = Promise.withResolvers<typeof settings>();
  mocks.settings.mockReturnValue(data.promise);
  const page = stream(OrganizationPage);
  try {
    await expect.poll(page.html).toContain('data-testid="protected-page-header"');
    expect(page.html().match(/<h1\b/g)).toHaveLength(1);
    expect(page.html()).toContain('data-slot="skeleton"');
    expect(page.html()).not.toContain('data-testid="organization-name"');
  } finally {
    data.resolve(settings);
    await page.complete;
  }
  expect(page.errors).toEqual([]);
  expect(page.html()).toContain('data-testid="organization-name"');
  expect(page.html()).not.toContain('data-testid="open-staff-invitation"');
  expect(mocks.settings).toHaveBeenCalledOnce();
  expect(mocks.members).not.toHaveBeenCalled();
  expect(mocks.invitations).not.toHaveBeenCalled();
});
