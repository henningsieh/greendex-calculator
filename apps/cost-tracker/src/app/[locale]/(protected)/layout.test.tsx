// @vitest-environment node

import { PassThrough } from "node:stream";

import { ORGANIZATION_ROLES } from "@greendex/auth/permissions";
import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup, renderToPipeableStream } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { messages } from "@/__tests__/i18n";

const mocks = vi.hoisted(() => ({
  onboardingNextStep: vi.fn(),
  connection: vi.fn().mockResolvedValue(undefined),
  getSession: vi.fn(),
  listMemberships: vi.fn(),
  canViewPartnerNetwork: vi.fn(),
  cookies: vi.fn(),
}));

vi.mock("next/server", () => ({ connection: mocks.connection }));

// The shell restores the persisted sidebar state from this cookie.
vi.mock("next/headers", () => ({ cookies: mocks.cookies }));
vi.mock("server-only", () => ({}));

vi.mock("@/lib/session", () => ({
  getSession: mocks.getSession,
}));

vi.mock("@/lib/orpc/orpc", () => ({
  orpc: {
    authentication: { onboardingNextStep: mocks.onboardingNextStep },
    organizations: { listMemberships: mocks.listMemberships },
  },
}));

vi.mock("@/features/organizations/access", () => ({
  canViewPartnerNetwork: mocks.canViewPartnerNetwork,
}));

vi.mock("@/components/app-navigation", () => ({
  AppNavigation: ({ email }: { email?: string }) => <p data-email={email}>nav</p>,
}));

// Navigation visibility moved into the sidebar; the shell passes the flags there.
vi.mock("@/components/app-sidebar", () => ({
  AppSidebar: ({
    showOrganizationSwitcher,
    activeOrganizationId,
    showOrganization,
    showPartnerOrganizations,
  }: {
    showOrganizationSwitcher?: boolean;
    activeOrganizationId?: string;
    showOrganization?: boolean;
    showPartnerOrganizations?: boolean;
  }) => (
    <p
      data-organization={String(showOrganization)}
      data-partner-network={String(showPartnerOrganizations)}
    >
      Staff shell; switcher {showOrganizationSwitcher ? "shown" : "hidden"} for{" "}
      {activeOrganizationId}
    </p>
  ),
}));

vi.mock("@/features/authentication/components/no-organization-access", () => ({
  NoOrganizationAccess: () => <p>Create Organization recovery</p>,
}));

vi.mock("@/features/authentication/components/select-organization", () => ({
  SelectOrganization: () => <p>Select Organization recovery</p>,
}));

import ProtectedLayout from "@/app/[locale]/(protected)/layout";
import { ProtectedShell } from "@/components/protected-shell";

const ownerMembership = {
  id: "org-a",
  name: "Alpha",
  role: ORGANIZATION_ROLES.OrganizationOwner,
};
const participantMembership = {
  id: "org-b",
  name: "Beta",
  role: ORGANIZATION_ROLES.Participant,
};

function session(activeOrganizationId: string | null) {
  return {
    user: {
      id: "user-1",
      email: "user@example.org",
      name: "User",
      createdAt: new Date(),
    },
    session: { id: "session-1", activeOrganizationId },
  };
}

describe("ProtectedLayout Organization context", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.onboardingNextStep.mockResolvedValue({
      nextStep: "continue",
      entryContext: "direct",
      availableActions: [{ kind: "continue", destination: "/projects" }],
    });
    mocks.canViewPartnerNetwork.mockResolvedValue(true);
    mocks.cookies.mockResolvedValue({ get: () => undefined });
  });

  it("offers creation recovery without Memberships", async () => {
    mocks.getSession.mockResolvedValue(session(null));
    mocks.listMemberships.mockResolvedValue([]);
    mocks.onboardingNextStep.mockResolvedValue({
      nextStep: "create-organization",
      entryContext: "direct",
      availableActions: [{ kind: "create-organization" }, { kind: "sign-out" }],
    });

    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="UTC">
        {await ProtectedShell({ children: <p>child</p> })}
      </NextIntlClientProvider>,
    );

    expect(mocks.connection).toHaveBeenCalledOnce();
    expect(mocks.connection.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.getSession.mock.invocationCallOrder[0],
    );
    expect(html).toContain("Create Organization recovery");
    expect(html).toContain('<div hidden=""><p>child</p></div>');
  });

  it("offers selection recovery for stale active context", async () => {
    mocks.getSession.mockResolvedValue(session("org-deleted"));
    mocks.listMemberships.mockResolvedValue([ownerMembership]);
    mocks.onboardingNextStep.mockResolvedValue({
      nextStep: "select-organization",
      entryContext: "direct",
      availableActions: [
        { kind: "select-organization", organizations: [ownerMembership] },
        { kind: "sign-out" },
      ],
    });

    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="UTC">
        {await ProtectedShell({ children: <p>child</p> })}
      </NextIntlClientProvider>,
    );

    expect(html).toContain("Select Organization recovery");
    expect(html).toContain('<div hidden=""><p>child</p></div>');
  });

  it("renders the staff shell with a switcher for staff Memberships", async () => {
    mocks.getSession.mockResolvedValue(session("org-a"));
    mocks.listMemberships.mockResolvedValue([
      ownerMembership,
      participantMembership,
    ]);

    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="UTC">
        {await ProtectedShell({ children: <p>child</p> })}
      </NextIntlClientProvider>,
    );

    expect(html).toContain("Staff shell; switcher shown for org-a");
    expect(html).toContain("child");
    expect(html).toContain('data-organization="true"');
    expect(html).toContain('data-partner-network="true"');
  });

  it("renders the staff shell without a switcher for pure Participants", async () => {
    mocks.getSession.mockResolvedValue(session("org-b"));
    mocks.listMemberships.mockResolvedValue([participantMembership]);

    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="UTC">
        {await ProtectedShell({ children: <p>child</p> })}
      </NextIntlClientProvider>,
    );

    expect(html).toContain("Staff shell; switcher hidden for org-b");
  });

  it.each([
    ["admin,participant", true],
    ["project-coordinator", false],
    ["participant", false],
  ])(
    "uses the active Membership (%s) for Organization navigation",
    async (role, visible) => {
      mocks.getSession.mockResolvedValue(session("org-b"));
      mocks.listMemberships.mockResolvedValue([
        ownerMembership,
        { ...participantMembership, role },
      ]);

      const html = renderToStaticMarkup(
        <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="UTC">
          {await ProtectedShell({ children: <p /> })}
        </NextIntlClientProvider>,
      );

      expect(html).toContain(`data-organization="${visible}"`);
    },
  );
});

it("streams neutral chrome before the session gate resolves", async () => {
  vi.clearAllMocks();
  let resolveSession!: (value: ReturnType<typeof session>) => void;
  mocks.getSession.mockReturnValue(
    new Promise((resolve) => {
      resolveSession = resolve;
    }),
  );
  mocks.onboardingNextStep.mockResolvedValue({
    nextStep: "continue",
    entryContext: "direct",
    availableActions: [{ kind: "continue", destination: "/projects" }],
  });
  mocks.listMemberships.mockResolvedValue([ownerMembership]);
  mocks.canViewPartnerNetwork.mockResolvedValue(false);
  const destination = new PassThrough();
  let html = "";
  destination.setEncoding("utf8");
  const shell = new Promise<void>((resolve) => {
    destination.on("data", (chunk: string) => {
      html += chunk;
      if (html.includes("Loading Cost Tracker")) resolve();
    });
  });
  const complete = new Promise<void>((resolve) => destination.on("end", resolve));
  const { pipe } = renderToPipeableStream(
    <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="UTC">
      <div>
        <ProtectedLayout>
          <p>Private child</p>
        </ProtectedLayout>
      </div>
    </NextIntlClientProvider>,
    { onShellReady: () => pipe(destination) },
  );
  await shell;
  expect(html).toContain("Cost Tracker");
  expect(html).toContain('data-slot="skeleton"');
  expect(html).not.toContain("Private child");
  expect(html).not.toContain("Staff shell");
  expect(html).not.toContain("user@example.org");
  expect(mocks.listMemberships).not.toHaveBeenCalled();
  resolveSession(session("org-a"));
  await complete;
  expect(html).toContain("Staff shell");
  expect(html).toContain("Private child");
  expect(html).toContain('data-organization="true"');
  expect(html).toContain('data-partner-network="false"');
});

it("redirects a signed-out request to sign-in instead of rendering the page", async () => {
  vi.clearAllMocks();
  mocks.getSession.mockResolvedValue(null);

  // redirect() throws a framework control-flow error carrying NEXT_REDIRECT.
  await expect(
    ProtectedShell({ children: <p>Page guard</p> }),
  ).rejects.toMatchObject({ digest: expect.stringContaining("NEXT_REDIRECT") });
  expect(mocks.listMemberships).not.toHaveBeenCalled();
});
