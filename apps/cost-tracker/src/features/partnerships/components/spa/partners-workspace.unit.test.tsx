import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createAgent } from "@ui-sdk/react/agent";
import { beforeEach, expect, it, vi } from "vitest";

import { renderWithMessages } from "@/__tests__/render-with-messages";
import { ShellWorkArea } from "@/features/shell/components/spa/shell-work-area";

const fixtures = vi.hoisted(() => ({
  route: { destination: "partners", organizationId: "" },
  assignments: vi.fn(),
  invitations: vi.fn(),
}));

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useSelectedLayoutSegment: () => fixtures.route.destination,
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
    <button
      type="button"
      data-testid="fixture-action"
      aria-label="Dismiss"
      data-invitation-id={invitationId ?? undefined}
      data-partner-id={partnerId ?? undefined}
      onClick={onDismiss}
    />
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
    ]);
});

const closed = { open: false, expanded: false, width: 420 };

function renderWorkspace({ organizationId }: { organizationId?: string } = {}) {
  const client = new QueryClient();
  function workspace(partnerId?: string, activeOrganizationId = "host") {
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
            claims: true,
            partners: true,
            organization: true,
          }}
          panelStates={{
            projects: closed,
            claims: closed,
            partners: closed,
            organization: closed,
          }}
        >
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
  const { rerender } = renderWithMessages(workspace(organizationId));
  return {
    navigate: (partnerId?: string, activeOrganizationId?: string) =>
      rerender(workspace(partnerId, activeOrganizationId)),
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

it("does not mount actions for an unavailable Partner", async () => {
  renderWorkspace({ organizationId: "outside-network" });
  expect(await screen.findByTestId("partner-unavailable")).toBeVisible();
  expect(screen.queryByTestId("partner-profile")).not.toBeInTheDocument();
  expect(screen.queryByTestId("fixture-action")).not.toBeInTheDocument();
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
    expect(inbox.getAllByTestId(/^invitation-row-/)).toHaveLength(1);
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

it("restores focus to the inbox when the invitation row is no longer visible", async () => {
  renderWorkspace();
  fireEvent.click(await screen.findByTestId("invitation-row-open"));
  fireEvent.click(screen.getByTestId("invitation-filter-used"));
  fireEvent.click(screen.getByTestId("fixture-action"));
  expect(screen.getByTestId("partners-inbox")).toHaveFocus();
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
