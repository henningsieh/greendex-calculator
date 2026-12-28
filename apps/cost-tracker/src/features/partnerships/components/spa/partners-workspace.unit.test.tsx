import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createAgent } from "@ui-sdk/react/agent";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { useLayoutEffect } from "react";
import { beforeEach, expect, it, vi } from "vitest";

import { renderWithMessages } from "@/__tests__/render-with-messages";
import { ShellWorkArea } from "@/features/shell/components/spa/shell-work-area";

const fixtures = vi.hoisted(() => {
  const pendingClose: (() => void)[] = [];
  return {
    route: { destination: "partners", organizationId: "" },
    assignments: vi.fn(),
    invitations: vi.fn(),
    pendingClose,
  };
});

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useSelectedLayoutSegment: () => fixtures.route.destination,
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({
    organizationId: fixtures.route.organizationId || undefined,
  }),
}));

vi.mock("@/lib/i18n/routing", () => ({
  Link: ({
    href,
    prefetch: _prefetch,
    children,
    ...props
  }: React.ComponentProps<"a"> & { prefetch?: boolean }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@/lib/orpc/orpc", async (importOriginal) => {
  const { orpcQuery } = await importOriginal<typeof import("@/lib/orpc/orpc")>();
  const { list, listSetupLinks } = orpcQuery.projectPartnerships;
  return {
    orpcQuery: {
      projectPartnerships: {
        list: {
          queryOptions: (options: Parameters<typeof list.queryOptions>[0]) => ({
            ...list.queryOptions(options),
            queryFn: fixtures.assignments,
          }),
        },
        listSetupLinks: {
          queryOptions: (
            options: Parameters<typeof listSetupLinks.queryOptions>[0],
          ) => ({
            ...listSetupLinks.queryOptions(options),
            queryFn: fixtures.invitations,
          }),
        },
      },
    },
  };
});

vi.mock("./partner-actions", () => ({
  PartnerActions: ({
    invitationId,
    partnerId,
    onDismiss,
  }: {
    invitationId: string | null;
    partnerId: string | null;
    onDismiss: () => void;
  }) => (
    <>
      <button
        type="button"
        data-testid="fixture-action"
        aria-label="Dismiss"
        data-invitation-id={invitationId ?? undefined}
        data-partner-id={partnerId ?? undefined}
        onClick={() => fixtures.pendingClose.push(onDismiss)}
      />
      {!invitationId && !partnerId && (
        <input aria-label="Draft" data-testid="fixture-draft" />
      )}
    </>
  ),
}));

import { PartnerPanelFrame } from "./partner-panel-frame";
import { PartnerProfile } from "./partner-profile";
import { PartnersContext } from "./partners-context";
import { PartnersInbox } from "./partners-inbox";

const early = new Date("2025-03-01T10:00:00Z");
const late = new Date("2025-05-01T10:00:00Z");

function assignment(
  organizationId: string,
  projectId: string,
  projectName: string,
  assignedAt = late,
  costTrackerArchived = false,
) {
  return {
    organizationId,
    organizationName: "Shared fixture title",
    organizationCountry: "DE",
    id: `${organizationId}:${projectId}`,
    projectId,
    projectName,
    assignedAt,
    projectStatus: costTrackerArchived ? "archived" : "ready",
  };
}

function invitation(id: string, facts = {}) {
  return {
    id,
    projectId: "project-one",
    projectName: "Fixture Project",
    recipientEmail: `${id}@example.invalid`,
    enabled: true,
    expired: false,
    consumedAt: null,
    expiresAt: late,
    ...facts,
  };
}

beforeEach(() => {
  fixtures.pendingClose.length = 0;
  fixtures.route.destination = "partners";
  fixtures.route.organizationId = "";
  document.cookie = "shell_panel_partners=; Max-Age=0; Path=/";
  fixtures.assignments
    .mockReset()
    .mockResolvedValue([
      assignment("one", "project-one", "River", early),
      assignment("one", "project-two", "Forest"),
      assignment("one", "project-two", "Forest"),
      assignment("two", "project-three", "Coast", late, true),
    ]);
  fixtures.invitations
    .mockReset()
    .mockResolvedValue([
      invitation("used", { consumedAt: early }),
      invitation("expired", { expired: true }),
      invitation("closed", { enabled: false }),
      invitation("open"),
      invitation("second"),
    ]);
});

const closed = { open: false, expanded: false, width: 420 };

function OnScopeExit({ run }: { run: () => void }) {
  useLayoutEffect(() => run, [run]);
  return null;
}

function renderWorkspace({
  organizationId,
  onScopeExit,
}: { organizationId?: string; onScopeExit?: () => void } = {}) {
  const client = new QueryClient();
  function workspace(
    partnerId?: string,
    activeOrganizationId = "host",
    partnersAvailable = true,
  ) {
    const scope = { partnerId: partnerId ?? null, activeOrganizationId };
    fixtures.route.organizationId = partnerId ?? "";
    const partners = fixtures.route.destination === "partners";
    return (
      <QueryClientProvider client={client}>
        <ShellWorkArea
          activeOrganizationId={activeOrganizationId}
          workspaceTitle="fixture"
          context={
            partners ? (
              <PartnersContext key={activeOrganizationId} {...scope} />
            ) : null
          }
          panel={partners ? <PartnerPanelFrame {...scope} /> : null}
          availability={{
            projects: true,
            "claim-reviews": true,
            partners: partnersAvailable,
            organization: true,
          }}
          panelStates={{
            projects: closed,
            "claim-reviews": closed,
            partners: closed,
            organization: closed,
          }}
        >
          {onScopeExit && <OnScopeExit run={onScopeExit} />}
          {partners &&
            (partnerId ? (
              <PartnerProfile partnerId={partnerId} />
            ) : (
              <PartnersInbox
                key={activeOrganizationId}
                activeOrganizationId={activeOrganizationId}
              />
            ))}
        </ShellWorkArea>
      </QueryClientProvider>
    );
  }
  const { rerender } = renderWithMessages(
    <NuqsTestingAdapter>{workspace(organizationId)}</NuqsTestingAdapter>,
  );
  return {
    navigate: (
      partnerId?: string,
      activeOrganizationId?: string,
      partnersAvailable?: boolean,
    ) =>
      rerender(
        <NuqsTestingAdapter>
          {workspace(partnerId, activeOrganizationId, partnersAvailable)}
        </NuqsTestingAdapter>,
      ),
  };
}

it("groups same-named Partners by ID and matches Project names without changing totals", async () => {
  renderWorkspace({ organizationId: "one" });
  const result = await screen.findByTestId("partners-result-count");
  expect(result).toHaveAttribute("data-count", "2");
  expect(screen.getByTestId("partner-row-two")).toHaveAttribute(
    "data-project-count",
    "1",
  );
  const search = screen.getByTestId("partners-search");
  await userEvent.type(search, " forest ");
  expect(result).toHaveAttribute("data-count", "1");
  expect(screen.queryByTestId("partner-row-two")).not.toBeInTheDocument();
  expect(screen.getByTestId("partner-row-one")).toHaveAttribute(
    "aria-current",
    "page",
  );
  expect(screen.getByTestId("partner-row-one")).toHaveAttribute(
    "href",
    "/app/partners/one",
  );
  expect(screen.getByTestId("partner-row-one")).toHaveAttribute(
    "data-project-count",
    "2",
  );
  expect(screen.getByTestId("partner-profile")).toHaveAttribute(
    "data-project-count",
    "2",
  );
});

it("shows the earliest visible assignment and links each distinct Project", async () => {
  renderWorkspace({ organizationId: "one" });
  const profile = await screen.findByTestId("partner-profile");
  expect(profile).toHaveAttribute("data-organization-id", "one");
  expect(profile).toHaveAttribute(
    "data-earliest-assignment",
    "2025-03-01T10:00:00.000Z",
  );
  expect(
    within(profile).getByTestId("partner-project-project-one"),
  ).toHaveAttribute("href", "/app/projects/project-one");
  expect(
    within(profile).getByTestId("partner-project-project-one"),
  ).toHaveAttribute("data-assigned-at", "2025-03-01T10:00:00.000Z");
  expect(within(profile).getAllByTestId("project-status")[0]).toHaveAttribute(
    "data-status",
    "ready",
  );
  expect(
    within(profile).getAllByTestId("partner-project-project-two"),
  ).toHaveLength(1);
  expect(profile.querySelector("[data-country]")).toHaveAttribute(
    "data-country",
    "DE",
  );
  expect(screen.getByTestId("partners-back")).toHaveAttribute(
    "href",
    "/app/partners",
  );
});

it("distinguishes no matches from an empty network", async () => {
  renderWorkspace();
  await screen.findByTestId("partner-row-one");
  await userEvent.type(screen.getByTestId("partners-search"), "nonexistent");
  expect(screen.getByTestId("partners-no-results")).toBeVisible();
  expect(screen.queryByTestId("partners-network-empty")).not.toBeInTheDocument();
});

it("shows the empty network even when no invitation is selected", async () => {
  fixtures.assignments.mockResolvedValue([]);
  renderWorkspace();
  expect(await screen.findByTestId("partners-network-empty")).toBeVisible();
  expect(screen.queryByTestId("partners-no-results")).not.toBeInTheDocument();
});

it("shows no profile for an unavailable Partner", async () => {
  renderWorkspace({ organizationId: "outside-network" });
  expect(await screen.findByTestId("partner-unavailable")).toBeVisible();
  expect(screen.queryByTestId("partner-profile")).not.toBeInTheDocument();
});

it("starts on open invitations and filters by the four statuses", async () => {
  renderWorkspace();
  expect(await screen.findByTestId("invitation-row-open")).toHaveAttribute(
    "data-status",
    "open",
  );
  expect(screen.queryByTestId("invitation-row-used")).not.toBeInTheDocument();
  for (const status of ["used", "expired", "closed", "open"]) {
    fireEvent.click(screen.getByTestId(`invitation-filter-${status}`));
    const inbox = within(screen.getByTestId("partners-inbox"));
    expect(inbox.getByTestId(`invitation-row-${status}`)).toHaveAttribute(
      "data-status",
      status,
    );
    expect(inbox.getAllByTestId(/^invitation-row-/)).toHaveLength(
      status === "open" ? 2 : 1,
    );
  }
});

it("opens the selected invitation for assistive agents and restores focus on close", async () => {
  renderWorkspace();
  const opener = await screen.findByTestId("invitation-row-open");
  const agent = createAgent();
  const entry = agent
    .snapshot()
    .find(
      (item) =>
        item.component === "button" &&
        item.label?.includes("open@example.invalid") &&
        !item.offPage,
    );
  if (!entry?.ref) throw new Error("Invitation was not discoverable");
  expect(
    (await agent.act({ steps: [{ ref: entry.ref, action: "press" }] })).ok,
  ).toBe(true);
  expect(screen.getByTestId("fixture-action")).toHaveAttribute(
    "data-invitation-id",
    "open",
  );

  fireEvent.click(screen.getByTestId("shell-panel-close"));
  expect(opener).toHaveFocus();
  expect(screen.getByTestId("fixture-action")).not.toHaveAttribute(
    "data-invitation-id",
  );
});

function startClosingInvitation() {
  fireEvent.click(screen.getByTestId("fixture-action"));
  const complete = fixtures.pendingClose.shift();
  if (!complete) throw new Error("No invitation closure pending");
  return complete;
}

it("restores focus to the inbox after successful invitation closure", async () => {
  renderWorkspace();
  fireEvent.click(await screen.findByTestId("invitation-row-open"));
  const complete = startClosingInvitation();
  const filter = screen.getByTestId("invitation-filter-used");
  act(() => {
    filter.click();
    complete();
  });
  expect(screen.getByTestId("partners-inbox")).toHaveFocus();
  expect(screen.getByTestId("fixture-action")).not.toHaveAttribute(
    "data-invitation-id",
  );
  expect(screen.queryByTestId("invitation-row-open")).not.toBeInTheDocument();
});

it("discards private invitation selection after changing the Organization or route", async () => {
  const { navigate } = renderWorkspace();
  fireEvent.click(await screen.findByTestId("invitation-row-open"));
  navigate(undefined, "another-host");
  expect(screen.getByTestId("fixture-action")).not.toHaveAttribute(
    "data-invitation-id",
  );

  fireEvent.click(await screen.findByTestId("invitation-row-open"));
  navigate("one", "another-host");
  expect(await screen.findByTestId("partner-profile")).toBeVisible();
  expect(screen.getByTestId("fixture-action")).toHaveAttribute(
    "data-partner-id",
    "one",
  );
  navigate(undefined, "another-host");
  expect(screen.getByTestId("fixture-action")).not.toHaveAttribute(
    "data-invitation-id",
  );
});

it("returns focus to the inbox when a manual close cannot focus the opener", async () => {
  renderWorkspace();
  const opener = await screen.findByTestId("invitation-row-open");
  fireEvent.click(opener);
  opener.setAttribute("disabled", "");
  fireEvent.click(screen.getByTestId("shell-panel-close"));
  expect(screen.getByTestId("partners-inbox")).toHaveFocus();
});

it("resets the generic panel draft and returns focus to its trigger", () => {
  renderWorkspace();
  const trigger = screen.getByTestId("shell-panel-open");
  fireEvent.click(trigger);
  fireEvent.change(screen.getByTestId("fixture-draft"), {
    target: { value: "draft@example.invalid" },
  });
  fireEvent.click(screen.getByTestId("shell-panel-close"));
  expect(trigger).toHaveFocus();
  fireEvent.click(trigger);
  expect(screen.getByTestId("fixture-draft")).toHaveValue("");
});

it.each(["second", "open"])(
  "does not dismiss or move focus when a closure completes during selection of %s",
  async (invitationId) => {
    renderWorkspace();
    const opener = await screen.findByTestId("invitation-row-open");
    fireEvent.click(opener);
    const complete = startClosingInvitation();
    const panel = screen
      .getByTestId("shell-panel-close")
      .closest("[data-shell-panel]");
    const workspace = opener.closest('[data-shell="workspace"]');
    const nextOpener = screen.getByTestId(`invitation-row-${invitationId}`);

    act(() => {
      nextOpener.click();
      complete();
    });

    expect(panel).toHaveFocus();
    expect(workspace).toHaveAttribute("data-panel", "open");
    expect(nextOpener).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("fixture-action")).toHaveAttribute(
      "data-invitation-id",
      invitationId,
    );
    fireEvent.click(screen.getByTestId("shell-panel-close"));
    expect(nextOpener).toHaveFocus();
  },
);

it("ignores a completion after manual close", async () => {
  renderWorkspace();
  const opener = await screen.findByTestId("invitation-row-open");
  fireEvent.click(opener);
  const complete = startClosingInvitation();
  const close = screen.getByTestId("shell-panel-close");
  act(() => {
    close.click();
    complete();
  });
  expect(opener).toHaveFocus();
  expect(screen.getByTestId("fixture-action")).not.toHaveAttribute(
    "data-invitation-id",
  );
});

it.each(["route", "Organization", "access"])(
  "fences completions as the provider unmounts on a change of %s",
  async (boundary) => {
    let completeDuringExit: (() => void) | undefined;
    const { navigate } = renderWorkspace({
      onScopeExit: () => completeDuringExit?.(),
    });
    const opener = await screen.findByTestId("invitation-row-open");
    fireEvent.click(opener);
    const complete = startClosingInvitation();
    const workspace = opener.closest('[data-shell="workspace"]');
    const panel = screen
      .getByTestId("shell-panel-close")
      .closest("[data-shell-panel]");
    completeDuringExit = () => {
      completeDuringExit = undefined;
      expect(opener).toBeInTheDocument();
      expect(panel).toHaveFocus();
      complete();
      expect(workspace).toHaveAttribute("data-panel", "open");
      expect(panel).toHaveFocus();
    };

    if (boundary === "route") fixtures.route.destination = "dashboard";
    navigate(
      undefined,
      boundary === "Organization" ? "another-host" : "host",
      boundary !== "access",
    );
    expect(completeDuringExit).toBeUndefined();
    fixtures.route.destination = "partners";
    navigate();
    expect(screen.getByTestId("fixture-action")).not.toHaveAttribute(
      "data-invitation-id",
    );
  },
);
