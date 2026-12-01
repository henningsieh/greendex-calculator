import { ORPCError } from "@orpc/client";
import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithMessages as render } from "@/__tests__/render-with-messages";

vi.mock("@greendex/i18n/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@greendex/i18n/server")>()),
  getTranslations: (await import("@/__tests__/i18n")).getTranslations,
}));

const mocks = vi.hoisted(() => ({
  availableScopes: vi.fn(),
  getListOptions: vi.fn((scope: string) => ({
    queryKey: ["projects", scope],
  })),
  getPartnerFilterOptions: vi.fn(() => ({
    queryKey: ["projects", "partner-options"],
  })),
  hasOrganizationMembership: vi.fn().mockResolvedValue(true),
  getSession: vi.fn(),
  hasCostTrackerPermissions: vi.fn().mockResolvedValue(true),
  hydrateClient: vi.fn(
    ({ children }: { children: React.ReactNode; client: unknown }) => children,
  ),
  query: vi.fn((options: { queryKey: string[] }): Promise<unknown> =>
    options.queryKey[1] === "available-scopes"
      ? mocks.availableScopes()
      : Promise.resolve(undefined),
  ),
  swallowPrefetchError: vi.fn(),
}));

const queryClient = { query: mocks.query };

vi.mock("@/features/organizations/access", () => ({
  resolveActiveMembershipRole: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/features/projects/components/project-list", () => ({
  ProjectList: () => <p data-testid="project-list">Project list</p>,
}));
vi.mock("@/features/projects/components/project-list-section", () => ({
  ProjectListSection: () => (
    <p data-testid="project-list-section">Project list section</p>
  ),
}));
vi.mock("@/features/partnerships/components/partnership-actions", () => ({
  PartnershipActions: ({ projectId }: { projectId: string }) => (
    <button data-testid="host-partnership-actions" data-project-id={projectId}>
      Add Partner
    </button>
  ),
}));
vi.mock("@/features/partnerships/components/partner-network-guide", () => ({
  PartnerNetworkGuide: () => <p data-testid="partner-network-guide" />,
}));
vi.mock("@/features/partnerships/components/project-partnership-section", () => ({
  ProjectPartnershipSection: ({ canAssign }: { canAssign: boolean }) => (
    <p data-can-assign={canAssign} data-testid="project-partnership-section">
      Project Partnership manager
    </p>
  ),
}));
vi.mock(
  "@/features/participations/components/partnership-participants-section",
  () => ({
    PartnershipParticipantsSection: () => (
      <p data-testid="partnership-participants-section">
        Partnership participants section
      </p>
    ),
  }),
);
vi.mock(
  "@/features/participations/components/hosted-participants-section",
  () => ({
    HostedParticipantsSection: () => (
      <p data-testid="hosted-participants-section">Hosted participants section</p>
    ),
  }),
);
vi.mock("@/features/participations/components/hosted-participant-report", () => ({
  HostedParticipantReport: ({
    project,
  }: {
    project?: { name: string; country: string; location: string };
  }) => (
    <p
      data-testid="hosted-participant-report"
      data-country={project?.country}
      data-place={project?.location}
    >
      {project?.name ?? "Hosted participant report"}
    </p>
  ),
}));
vi.mock("@/features/projects/components/project-workspace-section", () => ({
  ProjectWorkspaceSection: () => (
    <p data-testid="project-workspace-section">Project workspace section</p>
  ),
}));
vi.mock("@/features/partnerships/components/project-partnership-manager", () => ({
  ProjectPartnershipManager: ({ canAssign }: { canAssign: boolean }) => (
    <p data-can-assign={canAssign} data-testid="project-partnership-manager">
      Project Partnership manager
    </p>
  ),
}));
vi.mock("@/features/participations/components/participant-coordination", () => ({
  ParticipantCoordination: ({ partnershipId }: { partnershipId: string }) => (
    <p data-partnership-id={partnershipId} data-testid="participant-coordination">
      Coordination for {partnershipId}
    </p>
  ),
}));
vi.mock("@/features/projects/components/project-workspace", () => ({
  ProjectWorkspace: ({ projectId }: { projectId: string }) => (
    <p data-project-id={projectId} data-testid="project-workspace">
      Project workspace: {projectId}
    </p>
  ),
}));
vi.mock("@/components/query-data-error-boundary", () => ({
  ProjectDataErrorBoundary: ({
    children,
    resource,
  }: {
    children: React.ReactNode;
    resource: string;
  }) => <div data-resource={resource}>{children}</div>,
}));
vi.mock("@/features/projects/list-query-options", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  getProjectAvailableScopesQueryOptions: () => ({
    queryKey: ["projects", "available-scopes"],
  }),
  getProjectListQueryOptions: mocks.getListOptions,
  getProjectPartnerFilterQueryOptions: mocks.getPartnerFilterOptions,
}));
vi.mock("@/lib/orpc/orpc", () => ({
  orpc: { projects: { scopes: mocks.availableScopes } },
  orpcQuery: {
    projects: {
      searchHosted: {
        queryOptions: () => ({ queryKey: ["projects", "search-hosted"] }),
      },
      get: {
        queryOptions: ({ input }: { input: { projectId: string } }) => ({
          queryKey: ["projects", "detail", input.projectId],
        }),
      },
    },
    projectPartnerships: {
      list: { queryOptions: () => ({ queryKey: ["partnerships", "list"] }) },
    },
    participations: {
      listPartnership: {
        queryOptions: ({ input }: { input: { partnershipId: string } }) => ({
          queryKey: ["participations", input.partnershipId],
        }),
      },
      listHostedReport: {
        queryOptions: ({ input }: { input: { projectId: string } }) => ({
          queryKey: ["participants-report", input.projectId],
        }),
      },
    },
  },
}));
vi.mock("next/headers", () => ({
  headers: () => Promise.resolve(new Headers()),
  cookies: () => Promise.resolve({ get: () => undefined }),
}));
vi.mock("next/server", () => ({
  connection: () => Promise.resolve(),
}));
vi.mock("@/lib/orpc/client.server", () => ({}));
vi.mock("server-only", () => ({}));
vi.mock("@/features/partnerships/procedures/assigned-partnerships", () => ({
  assignedPartnershipIds: vi.fn(async () => []),
}));
vi.mock("@/lib/orpc/middleware", () => ({
  hasCostTrackerPermissions: mocks.hasCostTrackerPermissions,
}));
vi.mock("@/lib/session", () => ({
  hasOrganizationMembership: mocks.hasOrganizationMembership,
  getSession: mocks.getSession,
  requireSession: vi.fn().mockResolvedValue({ user: { id: "test-user" } }),
  requireActiveOrganization: vi
    .fn()
    .mockResolvedValue({ organization: { name: "Host" } }),
}));
vi.mock("@/lib/tanstack-react-query/hydration", () => ({
  getQueryClient: () => queryClient,
  HydrateClient: mocks.hydrateClient,
  swallowPrefetchError: mocks.swallowPrefetchError,
}));

import PartnerOrganizationsPage from "@/app/[locale]/(protected)/partner-organizations/page";
import PartnershipParticipantsPage from "@/app/[locale]/(protected)/partnerships/[partnershipId]/participations/page";
import ProjectPage from "@/app/[locale]/(protected)/projects/[id]/page";
import HostedParticipantsPage from "@/app/[locale]/(protected)/projects/[id]/participants/page";
import ProjectsPage from "@/app/[locale]/(protected)/projects/page";

const { ProjectListSection: RealProjectListSection } = await vi.importActual<
  typeof import("@/features/projects/components/project-list-section")
>("@/features/projects/components/project-list-section");
const { ProjectPartnershipSection: RealProjectPartnershipSection } =
  await vi.importActual<
    typeof import("@/features/partnerships/components/project-partnership-section")
  >("@/features/partnerships/components/project-partnership-section");
const { PartnershipParticipantsSection: RealPartnershipParticipantsSection } =
  await vi.importActual<
    typeof import("@/features/participations/components/partnership-participants-section")
  >("@/features/participations/components/partnership-participants-section");
const { ProjectWorkspaceSection: RealProjectWorkspaceSection } =
  await vi.importActual<
    typeof import("@/features/projects/components/project-workspace-section")
  >("@/features/projects/components/project-workspace-section");
const { HostedParticipantsSection: RealHostedParticipantsSection } =
  await vi.importActual<
    typeof import("@/features/participations/components/hosted-participants-section")
  >("@/features/participations/components/hosted-participants-section");

describe("Cost Tracker Project data routes", () => {
  it("shows the manager without assignment tools when readable but not assignable", async () => {
    mocks.getSession.mockResolvedValue({
      session: {
        id: "session-1",
        userId: "user-1",
        activeOrganizationId: "org-1",
      },
      user: { id: "user-1", name: "Viewer", email: "viewer@example.com" },
    });
    // The page performs a single create-permission check now; the removed
    // network gate used to consume the first value of a true/false pair.
    mocks.hasCostTrackerPermissions.mockResolvedValueOnce(false);
    render(<>{await PartnerOrganizationsPage()}</>);
    expect(
      screen
        .getByTestId("project-partnership-section")
        .getAttribute("data-can-assign"),
    ).toBe("false");
  });

  it("renders the section for viewers without assignment tools and leaves denial to the query boundary", async () => {
    mocks.hasCostTrackerPermissions.mockResolvedValue(false);
    render(<>{await PartnerOrganizationsPage()}</>);
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(
      screen
        .getByTestId("project-partnership-section")
        .getAttribute("data-can-assign"),
    ).toBe("false");
  });
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.availableScopes.mockResolvedValue({ hosted: true, partner: true });
  });

  it("renders the page shell without awaiting section prefetches", async () => {
    render(<>{await ProjectsPage()}</>);

    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(screen.getByTestId("project-list-section")).toBeInTheDocument();
    const header = screen.getByTestId("protected-page-header");
    const body = screen.getByTestId("protected-page-body");
    expect(header).toContainElement(screen.getByRole("heading", { level: 1 }));
    expect(body).toContainElement(screen.getByTestId("project-list-section"));
    expect(header.nextElementSibling).toBe(body);
    expect(header.parentElement).toHaveClass("gap-6");
    expect(mocks.query).not.toHaveBeenCalled();
  });

  it("does not start Organization-scoped work while creation recovery is active", async () => {
    mocks.hasOrganizationMembership.mockResolvedValueOnce(false);

    await expect(ProjectsPage()).resolves.toBeNull();
    expect(mocks.hasCostTrackerPermissions).not.toHaveBeenCalled();
    expect(mocks.query).not.toHaveBeenCalled();
  });

  it("does not load a direct Project workspace during Organization recovery", async () => {
    mocks.hasOrganizationMembership.mockResolvedValueOnce(false);

    await expect(
      ProjectPage({ params: Promise.resolve({ id: "project-1" }) }),
    ).resolves.toBeNull();
    expect(mocks.query).not.toHaveBeenCalled();
  });

  it("renders instead of throwing when the viewer has no active Organization", async () => {
    // The shell keeps children mounted behind its Organization-recovery screen;
    // a refusal here must not replace that screen with an error page.
    mocks.hasCostTrackerPermissions.mockRejectedValue(
      new ORPCError("BAD_REQUEST", {
        data: { reason: "ACTIVE_ORGANIZATION_REQUIRED" },
      }),
    );

    render(<>{await ProjectsPage()}</>);

    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
  });

  it("keeps the other Project page shells outside their async sections", async () => {
    render(<>{await PartnerOrganizationsPage()}</>);
    render(
      <>
        {await PartnershipParticipantsPage({
          params: Promise.resolve({ partnershipId: "partnership-1" }),
        })}
      </>,
    );
    render(
      <>
        {await ProjectPage({
          params: Promise.resolve({ id: "project-1" }),
        })}
      </>,
    );
    render(
      <>
        {await HostedParticipantsPage({
          params: Promise.resolve({ id: "project-1" }),
        })}
      </>,
    );

    expect(
      screen.getByTestId("partnership-participants-section"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("project-workspace-section")).toBeInTheDocument();
    expect(screen.getByTestId("hosted-participants-section")).toBeInTheDocument();
    expect(mocks.query).not.toHaveBeenCalled();
  });

  it("defaults to Hosted and prefetches only the selected list", async () => {
    render(await RealProjectListSection({ searchParams: Promise.resolve({}) }));

    expect(mocks.availableScopes).toHaveBeenCalledOnce();
    expect(mocks.getListOptions).toHaveBeenCalledWith(
      "hosted",
      expect.objectContaining({
        pageSize: 25,
        status: ["open", "ready"],
        sort: [
          { field: "status", direction: "asc" },
          { field: "startDate", direction: "asc" },
        ],
      }),
    );
    expect(mocks.query).toHaveBeenCalledTimes(2);
    expect(mocks.query).toHaveBeenNthCalledWith(1, {
      queryKey: ["projects", "available-scopes"],
    });
    expect(mocks.query).toHaveBeenNthCalledWith(2, {
      queryKey: ["projects", "hosted"],
    });
    expect(screen.getByTestId("project-list")).toBeInTheDocument();
  });

  it("prefetches Partner options alongside a filtered Hosted deep link", async () => {
    render(
      await RealProjectListSection({
        searchParams: Promise.resolve({
          scope: "hosted",
          partnerOrganizationIds: ["partner-1"],
          cursor: "page-two",
        }),
      }),
    );

    expect(mocks.getPartnerFilterOptions).toHaveBeenCalledWith(
      expect.objectContaining({
        partnerOrganizationIds: ["partner-1"],
        cursor: "page-two",
      }),
    );
    expect(mocks.query).toHaveBeenCalledWith({
      queryKey: ["projects", "partner-options"],
    });
    expect(mocks.query).toHaveBeenCalledTimes(3);
  });

  it("uses Partner when requested and available", async () => {
    render(
      await RealProjectListSection({
        searchParams: Promise.resolve({ scope: "partner", window: "open" }),
      }),
    );

    expect(mocks.getListOptions).toHaveBeenCalledWith(
      "partner",
      expect.objectContaining({
        status: ["open", "ready"],
        sort: [
          { field: "status", direction: "asc" },
          { field: "startDate", direction: "asc" },
        ],
      }),
    );
    expect(screen.getByTestId("project-list")).toBeInTheDocument();
  });

  it("falls back to Partner when no Hosted Projects are available", async () => {
    mocks.availableScopes.mockResolvedValue({ hosted: false, partner: true });

    render(await RealProjectListSection({ searchParams: Promise.resolve({}) }));

    expect(screen.getByTestId("project-list")).toBeInTheDocument();
  });

  it("does not prefetch an list when no Project scope is available", async () => {
    mocks.availableScopes.mockResolvedValue({ hosted: false, partner: false });

    render(await RealProjectListSection({ searchParams: Promise.resolve({}) }));

    expect(mocks.getListOptions).not.toHaveBeenCalled();
    expect(mocks.query).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("project-list")).toBeInTheDocument();
  });

  it("prefetches Hosted Projects without a stale Partner cursor", async () => {
    mocks.availableScopes.mockResolvedValue({ hosted: true, partner: false });

    render(
      await RealProjectListSection({
        searchParams: Promise.resolve({
          cursor: "partner-cursor",
          scope: "partner",
        }),
      }),
    );

    expect(mocks.getListOptions).toHaveBeenCalledWith(
      "hosted",
      expect.objectContaining({ cursor: undefined }),
    );
  });

  it("prefetches Project Partnership management data", async () => {
    render(await RealProjectPartnershipSection({ canAssign: true }));

    expect(mocks.query).toHaveBeenCalledWith({
      queryKey: ["partnerships", "list"],
    });
    expect(screen.getByTestId("project-partnership-manager")).toHaveAttribute(
      "data-can-assign",
      "true",
    );
  });

  it("prefetches only the requested Partnership's server-authorized list", async () => {
    render(
      await RealPartnershipParticipantsSection({
        params: Promise.resolve({ partnershipId: "own-partnership" }),
      }),
    );
    expect(mocks.query).toHaveBeenCalledWith({
      queryKey: ["participations", "own-partnership"],
    });
    expect(screen.getByTestId("participant-coordination")).toHaveAttribute(
      "data-partnership-id",
      "own-partnership",
    );
  });

  it("prefetches the requested Hosting report and Project context", async () => {
    mocks.query
      .mockResolvedValueOnce({ projectId: "project-9" })
      .mockResolvedValueOnce({
        id: "project-9",
        relationship: "hosted",
        name: "Project",
        country: "FR",
        location: "Paris",
        startDate: new Date("2026-06-01T00:00:00Z"),
        endDate: new Date("2026-06-10T00:00:00Z"),
        archived: false,
      });
    render(
      await RealHostedParticipantsSection({
        params: Promise.resolve({ id: "project-9" }),
      }),
    );

    expect(mocks.query).toHaveBeenCalledWith({
      queryKey: ["participants-report", "project-9"],
    });
    expect(mocks.query).toHaveBeenCalledTimes(2);
    expect(
      document.querySelector('[data-country="FR"][data-place="Paris"]'),
    ).toBeVisible();
    expect(
      screen
        .getByRole("navigation")
        .querySelector('a[href$="/projects/project-9"]'),
    ).toBeVisible();
    expect(screen.getByTestId("hosted-participant-report")).toBeInTheDocument();
  });

  it.each([
    { archived: false, permission: true, visible: true },
    { archived: false, permission: false, visible: false },
    { archived: true, permission: true, visible: false },
  ])(
    "gates partnership setup by hosted lifecycle and permission",
    async ({ archived, permission, visible }) => {
      mocks.hasCostTrackerPermissions.mockResolvedValue(permission);
      mocks.query
        .mockResolvedValueOnce({ projectId: "project-9" })
        .mockResolvedValueOnce({
          id: "project-9",
          relationship: "hosted",
          archived,
        });
      render(
        await RealHostedParticipantsSection({
          params: Promise.resolve({ id: "project-9" }),
        }),
      );
      const action = screen.queryByTestId("host-partnership-actions");
      if (visible) expect(action).toHaveAttribute("data-project-id", "project-9");
      else expect(action).not.toBeInTheDocument();
      if (!archived)
        expect(mocks.hasCostTrackerPermissions).toHaveBeenCalledWith(
          expect.any(Headers),
          { projectPartnership: ["create"] },
        );
      else expect(mocks.hasCostTrackerPermissions).not.toHaveBeenCalled();
    },
  );

  it("hides partnership setup on permission failure", async () => {
    mocks.hasCostTrackerPermissions.mockRejectedValueOnce(
      new Error("unavailable"),
    );
    mocks.query
      .mockResolvedValueOnce({ projectId: "project-9" })
      .mockResolvedValueOnce({
        id: "project-9",
        relationship: "hosted",
        archived: false,
      });
    render(
      await RealHostedParticipantsSection({
        params: Promise.resolve({ id: "project-9" }),
      }),
    );
    expect(
      screen.queryByTestId("host-partnership-actions"),
    ).not.toBeInTheDocument();
  });

  it("omits the project link when the hosting report denies a direct request", async () => {
    mocks.query.mockRejectedValueOnce(new ORPCError("FORBIDDEN"));

    render(
      await RealHostedParticipantsSection({
        params: Promise.resolve({ id: "foreign-project" }),
      }),
    );

    expect(
      screen
        .getByRole("navigation")
        .querySelector('a[href$="/projects/foreign-project"]'),
    ).toBeNull();
    expect(mocks.query).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("hosted-participant-report")).toBeInTheDocument();
  });

  it.each([
    { relationship: "hosted", keepsLink: true },
    { relationship: "partner", keepsLink: false },
  ])(
    "checks the $relationship project context after a report failure",
    async ({ relationship, keepsLink }) => {
      mocks.query
        .mockRejectedValueOnce(new Error("Report unavailable"))
        .mockResolvedValueOnce({ id: "project-9", relationship });

      render(
        await RealHostedParticipantsSection({
          params: Promise.resolve({ id: "project-9" }),
        }),
      );

      const projectLink = screen
        .getByRole("navigation")
        .querySelector('a[href$="/projects/project-9"]');
      if (keepsLink) {
        expect(projectLink).toBeVisible();
      } else {
        expect(projectLink).toBeNull();
      }
      expect(screen.getByTestId("hosted-participant-report")).toBeInTheDocument();
    },
  );

  it("prefetches Project detail without depending on the list return destination", async () => {
    render(
      await RealProjectWorkspaceSection({
        params: Promise.resolve({ id: "project-1" }),
      }),
    );

    expect(mocks.query).toHaveBeenCalledWith({
      queryKey: ["projects", "detail", "project-1"],
    });
    expect(screen.getByTestId("project-workspace")).toHaveAttribute(
      "data-project-id",
      "project-1",
    );
  });
});
