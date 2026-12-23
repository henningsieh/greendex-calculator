import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";

import DashboardPage from "./page";

const { getSession, listOrganizations, query, selectRole } = vi.hoisted(() => ({
  getSession: vi.fn(),
  listOrganizations: vi.fn(),
  query: vi.fn(),
  selectRole: vi.fn(),
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@greendex/i18n/server", () => ({
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@greendex/i18n/client", () => ({
  useTranslations: () => (key: string) => key,
}));
vi.mock("@/lib/better-auth", () => ({
  auth: { api: { getSession, listOrganizations } },
}));
vi.mock("@greendex/database", () => ({
  db: {
    select: () => ({ from: () => ({ where: () => ({ limit: selectRole }) }) }),
  },
}));
vi.mock("@/components/providers/nuqs-adapter", () => ({
  NuqsProvider: ({ children }: { children: ReactNode }) => children,
}));
vi.mock(
  "@/features/organizations/components/organization-dashboard-stats",
  () => ({ OrganizationDashboardStats: () => <div data-testid="statistics" /> }),
);
vi.mock("@/features/organizations/components/users-table", () => ({
  TeamTableSkeleton: () => null,
}));
vi.mock("@/features/participants/components/participants-table", () => ({
  ParticipantsTable: () => <div data-testid="participants" />,
}));
vi.mock("@/features/projects/components/dashboard/projects-tab", () => ({
  ProjectsTab: () => <div data-testid="projects" />,
}));
vi.mock("@/lib/tanstack-react-query/hydration", () => ({
  getQueryClient: () => ({ query }),
  swallowPrefetchError: () => undefined,
}));
vi.mock("@/lib/orpc/orpc", () => ({
  orpcQuery: {
    projects: { list: { queryOptions: () => "projects.list" } },
    betterauth: { getSession: { queryOptions: () => "betterauth.getSession" } },
    organizations: {
      list: { queryOptions: () => "organizations.list" },
      getStats: { queryOptions: () => "organizations.getStats" },
    },
    members: { search: { queryOptions: () => "members.search" } },
  },
}));

afterEach(() => {
  vi.resetAllMocks();
});

it.each([
  ["coordinator", "", "projects", false],
  ["coordinator", "?tab=dashboard", "projects", false],
  ["coordinator", "?tab=participants", "projects", false],
  ["coordinator,participant", "?tab=projects", "projects", false],
  ["participant", "", "projects", false],
  ["owner", "", "statistics", true],
  ["admin,coordinator", "?tab=participants", "participants", true],
  ["admin", "?tab=projects", "projects", true],
] as const)(
  "renders %s with URL %s under its Organization access",
  async (role, searchParams, panel, organizationWide) => {
    getSession.mockResolvedValue({
      user: { id: "user" },
      session: { activeOrganizationId: "organization" },
    });
    listOrganizations.mockResolvedValue([{ id: "organization" }]);
    selectRole.mockResolvedValue([{ role }]);
    query.mockResolvedValue(undefined);

    const html = renderToStaticMarkup(
      <NuqsTestingAdapter searchParams={searchParams}>
        {await DashboardPage()}
      </NuqsTestingAdapter>,
    );
    const dashboard = new DOMParser().parseFromString(html, "text/html");

    expect(
      dashboard.querySelector(
        `[role="tabpanel"]:not([hidden]) [data-testid="${panel}"]`,
      ),
    ).not.toBeNull();
    expect(dashboard.querySelectorAll('[role="tab"]')).toHaveLength(
      organizationWide ? 3 : 1,
    );
    expect(query).toHaveBeenCalledWith("projects.list");
    for (const organizationQuery of [
      "members.search",
      "organizations.getStats",
    ]) {
      expect(query.mock.calls.some(([key]) => key === organizationQuery)).toBe(
        organizationWide,
      );
    }
  },
);
