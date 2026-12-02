import { ORPCError } from "@orpc/client";
import { QueryClient } from "@tanstack/react-query";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { notFound, redirect } from "next/navigation";
import { beforeEach, expect, it, vi } from "vitest";

import { renderWithMessages } from "@/__tests__/render-with-messages";
import PartnershipParticipantsPage from "@/features/participations/components/partnership-participants-page";

const mocks = vi.hoisted(() => ({
  scope: vi.fn(),
  project: vi.fn(),
  permission: vi.fn(),
  membership: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh: mocks.refresh }),
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@greendex/i18n/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@greendex/i18n/server")>()),
  getTranslations: async () => () => "Coordinate Participations",
}));
vi.mock("@/lib/session", () => ({
  getSession: async () => ({
    session: { activeOrganizationId: "partner" },
    user: { id: "coordinator" },
  }),
  hasOrganizationMembership: mocks.membership,
}));
vi.mock("@/lib/orpc/middleware", () => ({
  hasCostTrackerPermissions: mocks.permission,
}));
vi.mock("@/lib/tanstack-react-query/hydration", () => ({
  getQueryClient: () =>
    new QueryClient({ defaultOptions: { queries: { retry: false } } }),
}));
vi.mock("@/lib/orpc/orpc", () => ({
  orpcQuery: {
    projectPartnerships: {
      getScope: {
        queryOptions: () => ({ queryKey: ["scope"], queryFn: mocks.scope }),
      },
    },
    projects: {
      get: {
        queryOptions: () => ({ queryKey: ["project"], queryFn: mocks.project }),
      },
    },
  },
}));
vi.mock("@/features/organizations/organization-switch", () => ({
  useReadyOrganizationContext: () => ({
    organizationId: "partner",
    userId: "coordinator",
  }),
}));
vi.mock(
  "@/features/participations/components/partnership-participants-section",
  () => ({
    PartnershipParticipantsSection: ({
      project,
    }: {
      project?: { location: string };
    }) => (
      <div
        data-testid="participants-section"
        data-project-location={project?.location}
      />
    ),
  }),
);

const renderPage = () =>
  PartnershipParticipantsPage({
    params: Promise.resolve({ partnershipId: "partnership" }),
  });
const renderPageElement = async () => <>{await renderPage()}</>;

beforeEach(() => {
  mocks.membership.mockReset().mockResolvedValue(true);
  mocks.scope.mockReset().mockResolvedValue({ projectId: "project" });
  mocks.project.mockReset().mockResolvedValue({
    id: "project",
    relationship: "partner",
    partnership: { id: "partnership" },
    location: "Ljubljana",
    archived: false,
  });
  mocks.permission.mockReset().mockResolvedValue(true);
  mocks.refresh.mockReset();
});

it.each(["scope", "project", "permission"] as const)(
  "keeps the heading and retries server preparation after a %s failure",
  async (step) => {
    const failure = new Error();
    const readDiagnostic = vi.fn(() => "private diagnostic");
    Object.defineProperty(failure, "message", { get: readDiagnostic });
    mocks[step].mockRejectedValueOnce(failure);
    const view = renderWithMessages(await renderPageElement());
    const header = screen.getByTestId("protected-page-header");
    const body = screen.getByTestId("protected-page-body");
    const alert = within(body).getByRole("alert");
    expect(within(header).getByRole("heading", { level: 1 })).toBeVisible();
    expect(alert.querySelector('[data-slot="alert-title"]')).toBeVisible();
    expect(readDiagnostic).not.toHaveBeenCalled();
    expect(header.querySelector('a[href$="/projects/project"]')).toBeNull();
    expect(
      screen.queryByTestId("participation-actions-menu"),
    ).not.toBeInTheDocument();

    mocks.refresh.mockImplementation(async () =>
      view.rerender(await renderPageElement()),
    );
    await userEvent.click(within(alert).getByRole("button"));

    expect(await screen.findByTestId("participants-section")).toHaveAttribute(
      "data-project-location",
      "Ljubljana",
    );
    expect(header.querySelector('a[href$="/projects/project"]')).toBeVisible();
    expect(screen.getByTestId("participation-actions-menu")).toBeEnabled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(mocks[step]).toHaveBeenCalledTimes(2);
  },
);

it.each(["scope", "project", "permission"] as const)(
  "does not offer a frame retry when %s refuses access",
  async (step) => {
    mocks[step].mockRejectedValueOnce(new ORPCError("FORBIDDEN"));
    renderWithMessages(await renderPageElement());

    expect(
      within(screen.getByTestId("protected-page-header")).getByRole("heading", {
        level: 1,
      }),
    ).toBeVisible();
    expect(
      within(screen.getByTestId("protected-page-body")).queryByRole("button"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("participation-actions-menu"),
    ).not.toBeInTheDocument();
    const section = screen.getByTestId("participants-section");
    expect(section).toBeVisible();
    if (step === "permission") {
      expect(section).toHaveAttribute("data-project-location", "Ljubljana");
    } else {
      expect(section).not.toHaveAttribute("data-project-location");
    }
  },
);

it("keeps an ordinary negative permission check non-mutating and without retry", async () => {
  mocks.permission.mockResolvedValue(false);
  renderWithMessages(await renderPageElement());
  expect(screen.getByTestId("participants-section")).toHaveAttribute(
    "data-project-location",
    "Ljubljana",
  );
  expect(
    screen.queryByTestId("participation-actions-menu"),
  ).not.toBeInTheDocument();
  expect(
    within(screen.getByTestId("protected-page-body")).queryByRole("button"),
  ).not.toBeInTheDocument();
});

it("does not prepare a frame before Organization membership is ready", async () => {
  mocks.membership.mockResolvedValue(false);
  expect(await renderPage()).toBeNull();
  expect(mocks.scope).not.toHaveBeenCalled();
});

it.each([
  [() => notFound(), "NEXT_HTTP_ERROR_FALLBACK;404"],
  [() => redirect("/projects"), "NEXT_REDIRECT;replace;/projects;307;"],
] as const)(
  "lets Next handle navigation during preparation",
  async (navigate, digest) => {
    mocks.permission.mockImplementation(navigate);
    await expect(renderPage()).rejects.toMatchObject({ digest });
  },
);
