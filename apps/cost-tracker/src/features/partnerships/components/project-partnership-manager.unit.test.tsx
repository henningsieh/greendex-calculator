import { ORPCError } from "@orpc/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithMessages as render } from "@/__tests__/render-with-messages";
import { ProjectDataErrorBoundary } from "@/components/query-data-error-boundary";
import { createQueryClient } from "@/lib/tanstack-react-query/client";

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  remove: vi.fn(),
}));

vi.mock("@/lib/orpc/orpc", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/orpc/orpc")>();

  return {
    ...original,
    orpc: {
      projectPartnerships: {
        remove: mocks.remove,
      },
    },
    orpcQuery: {
      // NB: orpcQuery is a lazy proxy — never spread it. Reference the
      // routes the tree uses and override only the list queryFn.
      participations: {
        listHostedReport: original.orpcQuery.participations.listHostedReport,
      },
      projects: {
        listHosted: original.orpcQuery.projects.listHosted,
        listPartner: original.orpcQuery.projects.listPartner,
        get: original.orpcQuery.projects.get,
      },
      projectPartnerships: {
        list: {
          queryKey: () => original.orpcQuery.projectPartnerships.list.queryKey(),
          queryOptions: (
            ...args: Parameters<
              typeof original.orpcQuery.projectPartnerships.list.queryOptions
            >
          ) => ({
            ...original.orpcQuery.projectPartnerships.list.queryOptions(...args),
            queryFn: mocks.list,
          }),
        },
      },
    },
  };
});

import { ProjectPartnershipManager } from "@/features/partnerships/components/project-partnership-manager";
import { orpcQuery } from "@/lib/orpc/orpc";

type Partnership = {
  id: string;
  projectId: string;
  projectName: string;
  costTrackerArchived: boolean;
  organizationId: string;
  organizationName: string;
  assignedAt: Date;
  updatedAt: Date;
};

const existingPartnership: Partnership = {
  id: "partnership-existing",
  projectId: "project-existing",
  projectName: "Existing Project",
  costTrackerArchived: false,
  organizationId: "organization-existing",
  organizationName: "Existing Partner Organization",
  assignedAt: new Date("2026-02-01T12:00:00.000Z"),
  updatedAt: new Date("2026-02-01T12:00:00.000Z"),
};
async function renderManager(partnerships: Partnership[]) {
  const queryClient = createQueryClient();
  await queryClient.query(
    orpcQuery.projectPartnerships.list.queryOptions({
      meta: { costTrackerORPC: true },
    }),
  );
  const invalidateQueries = vi.spyOn(queryClient, "invalidateQueries");

  render(
    <QueryClientProvider client={queryClient}>
      <ProjectPartnershipManager canRemove />
    </QueryClientProvider>,
  );

  await screen.findByTestId(`partnership-row-${partnerships[0]?.id}`);
  return { invalidateQueries, queryClient };
}

function expectProjectDataInvalidation(
  invalidateQueries: ReturnType<typeof vi.fn>,
) {
  expect(invalidateQueries).toHaveBeenCalledWith({
    queryKey: orpcQuery.participations.listHostedReport.key({ type: "query" }),
  });
  // Red if any generated Project query family is removed from invalidateProjectData.
  expect(invalidateQueries).toHaveBeenCalledWith({
    queryKey: orpcQuery.projectPartnerships.list.queryKey(),
  });
  expect(invalidateQueries).toHaveBeenCalledWith({
    queryKey: orpcQuery.projects.listHosted.key({ type: "query" }),
  });
  expect(invalidateQueries).toHaveBeenCalledWith({
    queryKey: orpcQuery.projects.listPartner.key({ type: "query" }),
  });
  expect(invalidateQueries).toHaveBeenCalledWith({
    queryKey: orpcQuery.projects.get.key({ type: "query" }),
  });
}

describe("ProjectPartnershipManager", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    Element.prototype.scrollIntoView = vi.fn();
    mocks.list.mockReset();
    mocks.remove
      .mockReset()
      .mockResolvedValue({ id: existingPartnership.id, removed: true });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("disables removal and offers an explanation only for archived Projects", async () => {
    const archived = {
      ...existingPartnership,
      id: "archived",
      projectId: "archived-project",
      organizationId: "archived-org",
      costTrackerArchived: true,
    };
    mocks.list.mockResolvedValue([existingPartnership, archived]);
    await renderManager([existingPartnership, archived]);
    const user = userEvent.setup();
    await user.click(screen.getByTestId("partnership-actions-archived"));
    expect(
      await screen.findByTestId("remove-partnership-archived"),
    ).toHaveAttribute("aria-disabled", "true");
    await user.keyboard("{Escape}");
    const [explanation] = screen.getAllByTestId("archive-explanation-trigger");
    expect(screen.getAllByTestId("archive-explanation-trigger")).toHaveLength(1);
    explanation!.focus();
    await user.keyboard("{Enter}");
    expect(
      await screen.findByTestId("archive-explanation-content"),
    ).toBeVisible();
    expect(
      screen.getByTestId("open-partnership-project-archived-project"),
    ).toBeVisible();
  });

  it("filters by Partner and Project without duplicating project links", async () => {
    const secondPlacement = {
      ...existingPartnership,
      id: "second-placement",
      projectId: "second-project",
      projectName: "Second Project",
    };
    const secondPartner = {
      ...existingPartnership,
      id: "second-partner",
      organizationId: "other-org",
      organizationName: "Other Partner",
    };
    const assignments = [existingPartnership, secondPlacement, secondPartner];
    mocks.list.mockResolvedValue(assignments);
    await renderManager(assignments);
    const user = userEvent.setup();
    const search = screen.getByTestId("partnership-filter");
    const firstGroup = screen.getByTestId("partnership-project-project-existing");
    expect(within(firstGroup).getAllByRole("link")).toHaveLength(1);
    expect(within(firstGroup).getAllByRole("listitem")).toHaveLength(2);
    expect(within(firstGroup).getAllByRole("time")[0]).toHaveAttribute(
      "datetime",
      "2026-02-01T12:00:00.000Z",
    );
    await user.type(search, "existing partner");
    expect(screen.getByTestId("partnership-row-second-placement")).toBeVisible();
    expect(
      screen.queryByTestId("partnership-row-second-partner"),
    ).not.toBeInTheDocument();
    await user.clear(search);
    await user.type(search, "existing project");
    expect(screen.getByTestId("partnership-row-second-partner")).toBeVisible();
    expect(
      screen.queryByTestId("partnership-row-second-placement"),
    ).not.toBeInTheDocument();
    await user.clear(search);
    await user.type(search, "no matching partner");
    expect(screen.getByTestId("partnerships-no-results")).toBeVisible();
    expect(screen.queryByTestId("partnerships-empty")).not.toBeInTheDocument();
  });

  it("reports success after a failed removal followed by a successful removal", async () => {
    mocks.remove.mockRejectedValueOnce(
      new ORPCError("INTERNAL_SERVER_ERROR", { message: "db down" }),
    );
    mocks.list.mockResolvedValue([existingPartnership]);
    const user = userEvent.setup();
    await renderManager([existingPartnership]);

    const removeTrigger = screen.getByTestId(
      "partnership-actions-partnership-existing",
    );
    await user.click(removeTrigger);
    await user.click(
      await screen.findByTestId("remove-partnership-partnership-existing"),
    );
    await user.click(
      within(screen.getByRole("dialog")).getByTestId("confirm-dialog-execute"),
    );
    expect(await screen.findByTestId("partnership-feedback")).toHaveAttribute(
      "data-state",
      "error",
    );

    await user.click(removeTrigger);
    await user.click(
      await screen.findByTestId("remove-partnership-partnership-existing"),
    );
    await user.click(
      within(screen.getByRole("dialog")).getByTestId("confirm-dialog-execute"),
    );
    await waitFor(() => {
      expect(mocks.remove).toHaveBeenCalledTimes(2);
    });
    expect(screen.getByTestId("partnership-feedback")).toHaveAttribute(
      "data-state",
      "success",
    );
  });

  it("invalidates generated Project query families and refreshes the visible list after removal", async () => {
    mocks.list
      .mockResolvedValueOnce([existingPartnership])
      .mockResolvedValueOnce([]);
    const user = userEvent.setup();
    const { invalidateQueries } = await renderManager([existingPartnership]);

    await user.click(
      screen.getByTestId("partnership-actions-partnership-existing"),
    );
    await user.click(
      await screen.findByTestId("remove-partnership-partnership-existing"),
    );
    await user.click(
      within(screen.getByRole("dialog")).getByTestId("confirm-dialog-execute"),
    );

    await waitFor(() => {
      // Red if remove succeeds without invalidating the active list query.
      expect(screen.getByTestId("partnerships-empty")).toBeTruthy();
    });
    expect(mocks.remove).toHaveBeenCalledWith({ id: existingPartnership.id });
    expectProjectDataInvalidation(invalidateQueries);
  });
  it("keeps a cancelled removal intact and disables removal while executing", async () => {
    mocks.list.mockResolvedValue([existingPartnership]);
    mocks.remove.mockImplementation(() => new Promise(() => {}));
    const user = userEvent.setup();
    await renderManager([existingPartnership]);
    const trigger = screen.getByTestId(
      "partnership-actions-partnership-existing",
    );
    await user.click(trigger);
    await user.click(
      await screen.findByTestId("remove-partnership-partnership-existing"),
    );
    await user.keyboard("{Escape}");
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(trigger).toBeEnabled();
    await user.click(trigger);
    await user.click(
      await screen.findByTestId("remove-partnership-partnership-existing"),
    );
    await user.click(
      within(screen.getByRole("dialog")).getByTestId("confirm-dialog-execute"),
    );
    expect(mocks.remove).toHaveBeenCalledExactlyOnceWith({
      id: "partnership-existing",
    });
    expect(trigger).toBeDisabled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  it("shows the denial fallback when the partnership list query fails", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.list.mockRejectedValueOnce(
      new ORPCError("FORBIDDEN", { message: "denied" }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <ProjectDataErrorBoundary resource="Project Partnerships">
          <ProjectPartnershipManager canRemove={false} />
        </ProjectDataErrorBoundary>
      </QueryClientProvider>,
    );
    expect(await screen.findByTestId("data-error-fallback")).toBeInTheDocument();
    error.mockRestore();
  });
});
