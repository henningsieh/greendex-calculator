import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, screen, waitFor, within } from "@testing-library/react";
import { Suspense } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithMessages as render } from "@/__tests__/render-with-messages";

const mocks = vi.hoisted(() => ({
  report: {} as Record<string, unknown>,
  project: vi.fn(),
  loadReport: vi.fn(),
}));

vi.mock("@/lib/orpc/orpc", () => ({
  orpcQuery: {
    projects: {
      get: {
        queryOptions: ({ input }: { input: { projectId: string } }) => ({
          queryKey: ["project", input.projectId],
          queryFn: mocks.project,
          staleTime: Infinity,
        }),
      },
    },
    participations: {
      listHostedReport: {
        queryOptions: ({ input }: { input: { projectId: string } }) => ({
          queryKey: ["participants-report", input.projectId],
          queryFn: mocks.loadReport,
        }),
      },
    },
  },
}));

vi.mock("@/features/partnerships/components/partnership-actions", () => ({
  PartnershipShortcutLinks: ({ projectId }: { projectId: string }) => (
    <button data-testid="shortcuts" data-project-id={projectId}>
      Set up partner
    </button>
  ),
}));

import { HostedParticipantReport } from "@/features/participations/components/hosted-participant-report";
import { HostedParticipantsSkeleton } from "@/features/participations/components/loading-skeletons";

const participant = (name: string, agreement: "completed" | "pending") => ({
  id: `participation-${name}`,
  displayName: name,
  email: `${name.toLowerCase()}@example.org`,
  country: null,
  agreement,
});

function renderReport(canManage = false, archived = false) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <Suspense fallback={<p>Loading report</p>}>
        <HostedParticipantReport
          projectId="project-1"
          canManagePartnerships={canManage}
          project={{
            name: "Summer project",
            location: "Paris",
            country: "FR",
            startDate: new Date("2026-06-01T00:00:00Z"),
            endDate: new Date("2026-06-10T00:00:00Z"),
            archived,
            partnerOrganizations: (
              mocks.report.organizations as { name: string }[]
            ).map((org) => ({ organizationName: org.name })),
          }}
        />
      </Suspense>
    </QueryClientProvider>,
  );
  return queryClient;
}

beforeEach(() => {
  mocks.project.mockReset();
  mocks.project.mockResolvedValue(null);
  mocks.loadReport.mockReset();
  mocks.loadReport.mockImplementation(async () => mocks.report);
  mocks.report = {
    projectId: "project-1",
    agreement: { versionId: "fixture-v1", published: true },
    organizations: [
      {
        id: "org-alpha",
        name: "Alpha Mobility",
        country: "FR",
        participantCount: 2,
        completedCount: 1,
        pendingCount: 1,
        participants: [
          participant("Zoe", "completed"),
          participant("Amy", "pending"),
        ],
      },
    ],
  };
});

describe("Hosting Participant view", { timeout: 20_000 }, () => {
  it("shows authorized Project facts while the report waits, then reveals real counts and Participants", async () => {
    const project = {
      name: "Carbon Footprint Workshop",
      location: "Berlin",
      country: "DE",
      startDate: new Date("2026-03-10T00:00:00Z"),
      endDate: new Date("2026-03-15T00:00:00Z"),
      archived: true,
      partnerOrganizations: [
        { organizationName: "Alpha Mobility" },
        { organizationName: "Beta Mobility" },
      ],
    };
    const { promise, resolve } = Promise.withResolvers<typeof mocks.report>();
    mocks.loadReport.mockReturnValue(promise);
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <Suspense fallback={<HostedParticipantsSkeleton project={project} />}>
          <HostedParticipantReport projectId="project-1" project={project} />
        </Suspense>
      </QueryClientProvider>,
      { locale: "de" },
    );

    function expectProjectFacts() {
      const card = screen.getByTestId("participation-project-header");
      expect(within(card).getByRole("heading", { level: 2 })).toHaveAttribute(
        "data-project-name",
        "Carbon Footprint Workshop",
      );
      expect(card.querySelector('[data-country="DE"]')).toHaveAttribute(
        "data-place",
        "Berlin",
      );
      expect(
        Array.from(card.querySelectorAll("[data-partner-name]"), (node) =>
          node.getAttribute("data-partner-name"),
        ),
      ).toEqual(["Alpha Mobility", "Beta Mobility"]);
      expect(within(card).getByTestId("project-archived-status")).toBeVisible();
      return within(screen.getByTestId("project-metrics"));
    }

    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
    const pending = expectProjectFacts();
    const pendingMetrics = pending.getAllByRole("definition");
    expect(pendingMetrics).toHaveLength(2);
    for (const metric of pendingMetrics)
      expect(metric).not.toHaveAttribute("data-metric-value");
    expect(pending.getAllByTestId("loading-skeleton")).toHaveLength(2);
    expect(screen.getByTestId("report-organization-loading")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    expect(screen.queryByRole("list")).not.toBeInTheDocument();

    resolve(mocks.report);
    expect(
      await screen.findByTestId("report-participant-participation-Zoe"),
    ).toBeVisible();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    const ready = expectProjectFacts();
    expect(
      ready
        .getAllByRole("definition")
        .map((node) => node.getAttribute("data-metric-value")),
    ).toEqual(["2", "1"]);
    expect(ready.queryByTestId("loading-skeleton")).not.toBeInTheDocument();
  });

  it("recovers project details without a prefetched project and displays only hosted details", async () => {
    mocks.project.mockResolvedValue({
      relationship: "hosted",
      name: "Recovered project",
      location: "Paris",
      country: "FR",
      startDate: new Date("2026-06-01T00:00:00Z"),
      endDate: new Date("2026-06-10T00:00:00Z"),
      archived: false,
      partnerOrganizations: [],
    });
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <Suspense fallback={<p>Loading report</p>}>
          <HostedParticipantReport projectId="project-1" />
        </Suspense>
      </QueryClientProvider>,
    );
    const header = await screen.findByTestId("participation-project-header");
    expect(header).toBeVisible();
    expect(within(header).getByRole("heading", { level: 2 })).toHaveAttribute(
      "data-project-name",
      "Recovered project",
    );
    act(() => {
      client.setQueryData(["project", "project-1"], {
        relationship: "partner",
        name: "Partner project details",
      });
    });
    await waitFor(() =>
      expect(
        screen.queryByTestId("participation-project-header"),
      ).not.toBeInTheDocument(),
    );
    expect(
      screen.getByTestId("report-participant-participation-Zoe"),
    ).toBeVisible();
  });

  it("updates project names and report groups from their separate live queries", async () => {
    const client = renderReport();
    const report = await screen.findByTestId("hosted-participant-report");
    act(() => {
      client.setQueryData(["project", "project-1"], {
        relationship: "hosted",
        name: "Summer project",
        location: "Paris",
        country: "FR",
        startDate: new Date("2026-06-01T00:00:00Z"),
        endDate: new Date("2026-06-10T00:00:00Z"),
        archived: false,
        partnerOrganizations: [{ organizationName: "Assigned partner" }],
      });
      client.setQueryData(["participants-report", "project-1"], {
        ...mocks.report,
        organizations: [],
      });
    });
    expect(await within(report).findByTestId("report-empty")).toBeVisible();
    expect(
      report.querySelector('[data-partner-name="Assigned partner"]'),
    ).toBeVisible();
    expect(
      report.querySelector('[data-partner-name="Alpha Mobility"]'),
    ).toBeNull();
  });
  it("shows grouped Participants and counts without controls", async () => {
    renderReport();
    const report = await screen.findByTestId("hosted-participant-report");
    expect(
      within(report).getAllByRole("heading", { level: 2 })[0],
    ).toHaveAttribute("data-project-name", "Summer project");
    expect(report.querySelector('[data-country="FR"]')).toHaveAttribute(
      "data-place",
      "Paris",
    );
    expect(report.querySelector("[data-partner-name]")).toHaveAttribute(
      "data-partner-name",
      "Alpha Mobility",
    );
    expect(within(report).getByTestId("project-active-status")).toBeVisible();
    expect(report).toHaveAttribute("data-agreement-published", "true");
    const metrics = within(
      within(report).getByTestId("project-metrics"),
    ).getAllByRole("definition");
    expect(metrics[0]).toHaveAttribute("data-metric-value", "2");
    expect(metrics[1]).toHaveAttribute("data-metric-value", "1");
    const organization = within(report).getByTestId(
      "report-organization-org-alpha",
    );
    expect(organization.querySelector('[data-country="FR"]')).toBeVisible();
    expect(
      organization.querySelector("[data-participant-count]"),
    ).toHaveAttribute("data-participant-count", "2");
    expect(organization.querySelector("[data-completed-count]")).toHaveAttribute(
      "data-completed-count",
      "1",
    );
    expect(organization.querySelector("[data-pending-count]")).toHaveAttribute(
      "data-pending-count",
      "1",
    );
    expect(within(organization).getAllByRole("listitem")).toHaveLength(2);
    expect(
      within(organization).getByTestId("report-participant-participation-Zoe"),
    ).toBeVisible();
    expect(
      within(organization).getByTestId("report-participant-participation-Amy"),
    ).toBeVisible();
    expect(within(report).queryAllByRole("button")).toHaveLength(0);
    expect(within(report).queryAllByRole("link")).toHaveLength(0);
  });

  it("reports an empty Project without inventing Invitees", async () => {
    mocks.report = {
      projectId: "project-1",
      agreement: { versionId: "fixture-v1", published: true },
      organizations: [],
    };
    renderReport();

    const report = await screen.findByTestId("hosted-participant-report");
    const notice = within(report).getByTestId("report-empty");
    expect(notice).toBeVisible();
    expect(
      within(report).queryByTestId("report-organization-empty"),
    ).not.toBeInTheDocument();
    expect(notice.querySelector('[data-slot="card"]')).not.toBeInTheDocument();
    expect(within(report).queryAllByRole("button")).toHaveLength(0);
  });

  it.each([
    { canManage: true, archived: false, visible: true },
    { canManage: false, archived: false, visible: false },
    { canManage: true, archived: true, visible: false },
  ])(
    "gates empty-state setup shortcuts",
    async ({ canManage, archived, visible }) => {
      mocks.report = {
        projectId: "project-1",
        agreement: { versionId: "fixture-v1", published: true },
        organizations: [],
      };
      renderReport(canManage, archived);
      const empty = await screen.findByTestId("report-empty");
      if (visible)
        expect(within(empty).getByTestId("shortcuts")).toHaveAttribute(
          "data-project-id",
          "project-1",
        );
      else
        expect(within(empty).queryByTestId("shortcuts")).not.toBeInTheDocument();
    },
  );

  it("shows an empty card for a partner with no participants", async () => {
    mocks.report = {
      projectId: "project-1",
      agreement: { versionId: "fixture-v1", published: true },
      organizations: [
        {
          id: "empty",
          name: "Empty partner",
          country: "FR",
          participantCount: 0,
          completedCount: 0,
          pendingCount: 0,
          participants: [],
        },
      ],
    };
    renderReport();
    const group = await screen.findByTestId("report-organization-empty");
    expect(within(group).getByTestId("report-group-empty")).toBeVisible();
  });

  it("flags an unpublished required agreement without hiding joined Participants", async () => {
    mocks.report = {
      ...(mocks.report as Record<string, unknown>),
      agreement: { versionId: "PENDING-v2", published: false },
    };
    renderReport();

    const report = await screen.findByTestId("hosted-participant-report");
    expect(report).toHaveAttribute("data-agreement-published", "false");
    expect(
      within(report).getByTestId("unpublished-agreement"),
    ).toBeInTheDocument();
    expect(
      within(report).getByTestId("report-participant-participation-Zoe"),
    ).toBeVisible();
  });
});
