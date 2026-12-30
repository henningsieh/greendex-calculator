import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithMessages as render } from "@/__tests__/render-with-messages";

const navigation = vi.hoisted(() => ({ search: "" }));

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useSearchParams: () => new URLSearchParams(navigation.search),
}));

const fixtures = vi.hoisted(() => {
  const data = {
    rows: [
      {
        partnershipId: "one",
        projectId: "project-one",
        projectName: "Forest",
        organizationId: "partner-a",
        organizationName: "Partner A",
        status: "submitted" as const,
        submittedAt: new Date("2026-11-01T00:00:00.000Z"),
        reimbursementAmountEur: "1200.00",
      },
      {
        partnershipId: "two",
        projectId: "project-two",
        projectName: "River",
        organizationId: "partner-b",
        organizationName: "Partner B",
        status: "submitted" as const,
        submittedAt: new Date("2026-11-02T00:00:00.000Z"),
        reimbursementAmountEur: "450.00",
      },
    ],
    metrics: {
      whole: { claimCount: 2, projectCount: 2, partnerOrganizationCount: 2 },
      filtered: { claimCount: 2, projectCount: 2, partnerOrganizationCount: 2 },
    },
    partnerOptions: [
      { id: "partner-a", name: "Partner A" },
      { id: "partner-b", name: "Partner B" },
    ],
    nextCursor: "next-token" as string | undefined,
    previousCursor: undefined as string | undefined,
  };
  return {
    data,
    inputs: [] as {
      search?: string;
      partnerOrganizationId?: string;
      sort?: string;
      cursor?: string;
      pageSize?: number;
    }[],
    query: vi.fn(),
  };
});

vi.mock("@/lib/orpc/orpc", () => ({
  orpcQuery: {
    claims: {
      listReviewQueue: {
        queryOptions: ({
          input,
        }: {
          input: {
            search?: string;
            partnerOrganizationId?: string;
            sort?: string;
            cursor?: string;
            pageSize?: number;
          };
        }) => {
          fixtures.inputs.push(input);
          return {
            queryKey: ["claims", "review-queue", input],
            queryFn: () => fixtures.query(),
          };
        },
      },
    },
  },
}));

import { ClaimQueueContext } from "@/features/claims/components/spa/claim-queue-context";
import { ClaimReviewsContextSkeleton } from "@/features/claims/components/spa/claim-queue-context-skeleton";

function renderContext({
  partnershipId = null,
  searchParams = "",
  onUrlUpdate = vi.fn(),
}: {
  partnershipId?: string | null;
  searchParams?: string;
  onUrlUpdate?: (update: { queryString: string }) => void;
} = {}) {
  navigation.search = searchParams;
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <NuqsTestingAdapter
      hasMemory
      searchParams={searchParams}
      onUrlUpdate={onUrlUpdate}
    >
      <QueryClientProvider client={client}>
        <ClaimQueueContext partnershipId={partnershipId} />
      </QueryClientProvider>
    </NuqsTestingAdapter>,
  );
}

const zeroMetrics = {
  claimCount: 0,
  projectCount: 0,
  partnerOrganizationCount: 0,
};

describe("Claim Reviews queue context", () => {
  beforeEach(() => {
    fixtures.inputs.length = 0;
    fixtures.query.mockReset().mockResolvedValue(fixtures.data);
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("restores queue URL state, reports whole and filtered metrics, and marks the selection", async () => {
    renderContext({
      partnershipId: "two",
      searchParams:
        "?search=forest&partnerOrganizationId=partner-a&sort=project-desc&pageSize=50&cursor=cursor-token",
    });

    const rows = await screen.findAllByTestId("claim-review-row");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveAttribute(
      "href",
      "/en-GB/app/claim-reviews/one?search=forest&partnerOrganizationId=partner-a&sort=project-desc&pageSize=50&cursor=cursor-token",
    );
    expect(rows[0]).not.toHaveAttribute("aria-current");
    expect(rows[1]).toHaveAttribute(
      "href",
      "/en-GB/app/claim-reviews/two?search=forest&partnerOrganizationId=partner-a&sort=project-desc&pageSize=50&cursor=cursor-token",
    );
    expect(rows[1]).toHaveAttribute("aria-current", "page");
    expect(rows[0]).toHaveAttribute("data-status", "submitted");
    expect(within(rows[0]!).getByTestId("claim-status")).toHaveAttribute(
      "data-status",
      "submitted",
    );
    expect(screen.getByTestId("claim-reviews-count")).toHaveAttribute(
      "data-count",
      "2",
    );
    const metrics = screen.getAllByTestId("claim-queue-metric");
    expect(metrics.map((metric) => metric.getAttribute("data-metric"))).toEqual([
      "claims",
      "projects",
      "partners",
    ]);
    expect(metrics[0]).toHaveAttribute("data-filtered", "2");
    expect(metrics[0]).toHaveAttribute("data-whole", "2");
    expect(fixtures.inputs.at(-1)).toEqual({
      search: "forest",
      partnerOrganizationId: "partner-a",
      sort: "project-desc",
      cursor: "cursor-token",
      pageSize: 50,
    });
    expect(screen.getByTestId("claim-queue-context")).toHaveClass(
      "max-md:hidden",
    );
  });

  it("keeps the queue full width on small screens until a Claim is selected", async () => {
    renderContext();
    const context = screen.getByTestId("claim-queue-context");
    expect(context).toHaveClass(
      "flex",
      "min-h-0",
      "flex-col",
      "max-md:max-h-[45%]",
      "max-md:border-b",
      "md:w-56",
      "md:border-e",
      "xl:w-72",
    );
    expect(context).not.toHaveClass("hidden");
    expect(context).not.toHaveClass("xl:flex");
    const rows = await screen.findAllByTestId("claim-review-row");
    expect(rows[0]).toHaveAttribute("href", "/en-GB/app/claim-reviews/one");
  });

  it("matches the responsive context treatment in the queue skeleton", () => {
    const { container, rerender } = render(<ClaimReviewsContextSkeleton />);
    expect(
      container.querySelector('[data-testid="claim-reviews-context-skeleton"]'),
    ).toHaveClass("flex", "max-md:max-h-[45%]", "md:w-56", "xl:w-72");
    rerender(<ClaimReviewsContextSkeleton record />);
    expect(
      container.querySelector('[data-testid="claim-reviews-context-skeleton"]'),
    ).toHaveClass("max-md:hidden");
  });

  it("shows no rows or empty state until the queue arrives", async () => {
    const pending = Promise.withResolvers<typeof fixtures.data>();
    fixtures.query.mockReturnValue(pending.promise);
    renderContext();

    expect(screen.getByTestId("claim-queue-context")).toBeInTheDocument();
    expect(screen.queryByTestId("claim-review-row")).toBeNull();
    expect(screen.queryByTestId("claim-reviews-empty")).toBeNull();
    expect(screen.queryByTestId("claim-reviews-empty-page")).toBeNull();
    expect(screen.queryByTestId("claim-reviews-no-matches")).toBeNull();
    expect(screen.queryByTestId("claim-reviews-count")).toBeNull();

    pending.resolve(fixtures.data);
    expect(await screen.findAllByTestId("claim-review-row")).toHaveLength(2);
  });

  it("keeps the previous rows visible while the next page loads and paginates with cursors", async () => {
    const onUrlUpdate = vi.fn();
    renderContext({ onUrlUpdate });
    await screen.findAllByTestId("claim-review-row");

    const nextPage = screen.getByTestId("claim-reviews-next-page");
    expect(screen.getByTestId("claim-reviews-previous-page")).toBeDisabled();
    const next = Promise.withResolvers<typeof fixtures.data>();
    fixtures.query.mockReturnValue(next.promise);
    await userEvent.click(nextPage);

    await waitFor(() =>
      expect(onUrlUpdate).toHaveBeenLastCalledWith(
        expect.objectContaining({
          queryString: expect.stringContaining("cursor=next-token"),
        }),
      ),
    );
    expect(screen.getAllByTestId("claim-review-row")).toHaveLength(2);

    next.resolve({
      ...fixtures.data,
      rows: [
        {
          ...fixtures.data.rows[0]!,
          partnershipId: "three",
          projectName: "Coast",
        },
      ],
      previousCursor: "previous-token",
      nextCursor: undefined,
    });
    const row = await screen.findByTestId("claim-review-row");
    expect(row).toHaveAttribute("data-partnership-id", "three");
    expect(screen.getByTestId("claim-reviews-previous-page")).toBeEnabled();

    const previous = Promise.withResolvers<typeof fixtures.data>();
    fixtures.query.mockReturnValue(previous.promise);
    await userEvent.click(screen.getByTestId("claim-reviews-previous-page"));
    await waitFor(() =>
      expect(onUrlUpdate).toHaveBeenLastCalledWith(
        expect.objectContaining({
          queryString: expect.stringContaining("cursor=previous-token"),
        }),
      ),
    );
    expect(screen.getByTestId("claim-review-row")).toHaveAttribute(
      "data-partnership-id",
      "three",
    );
    previous.resolve(fixtures.data);
    await waitFor(() =>
      expect(screen.getAllByTestId("claim-review-row")).toHaveLength(2),
    );
  });

  it("disables both pagination buttons while placeholder rows are shown", async () => {
    fixtures.query.mockResolvedValueOnce({
      ...fixtures.data,
      previousCursor: "previous-token",
      nextCursor: "next-token",
    });
    renderContext();

    await screen.findAllByTestId("claim-review-row");
    expect(screen.getByTestId("claim-reviews-previous-page")).toBeEnabled();
    expect(screen.getByTestId("claim-reviews-next-page")).toBeEnabled();

    const next = Promise.withResolvers<typeof fixtures.data>();
    fixtures.query.mockReturnValue(next.promise);
    await userEvent.click(screen.getByTestId("claim-reviews-next-page"));

    await waitFor(() =>
      expect(screen.getByTestId("claim-reviews-next-page")).toBeDisabled(),
    );
    expect(screen.getByTestId("claim-reviews-previous-page")).toBeDisabled();
    expect(screen.getAllByTestId("claim-review-row")).toHaveLength(2);

    next.resolve({
      ...fixtures.data,
      rows: [
        {
          ...fixtures.data.rows[0]!,
          partnershipId: "three",
          projectName: "Coast",
        },
      ],
      previousCursor: "back-token",
      nextCursor: undefined,
    });
    await waitFor(() =>
      expect(screen.getByTestId("claim-review-row")).toHaveAttribute(
        "data-partnership-id",
        "three",
      ),
    );
    expect(screen.getByTestId("claim-reviews-previous-page")).toBeEnabled();
    expect(screen.getByTestId("claim-reviews-next-page")).toBeDisabled();
  });

  it("updates search, sort and page size through the URL and clears the cursor", async () => {
    const onUrlUpdate = vi.fn();
    renderContext({ searchParams: "?cursor=cursor-token", onUrlUpdate });
    await screen.findAllByTestId("claim-review-row");

    await userEvent.type(screen.getByTestId("claim-reviews-search"), "river");
    await waitFor(() =>
      expect(fixtures.inputs.at(-1)).toMatchObject({
        search: "river",
        cursor: undefined,
      }),
    );
    expect(onUrlUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        queryString: expect.stringContaining("search=river"),
      }),
    );
    expect(onUrlUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        queryString: expect.not.stringContaining("cursor="),
      }),
    );

    async function chooseOption(testId: string, value: string) {
      await userEvent.click(screen.getByTestId(testId));
      await userEvent.click(
        await screen.findByTestId(`${testId}-option-${value}`),
      );
    }

    await userEvent.click(screen.getByTestId("claim-reviews-sort"));
    expect(await screen.findAllByRole("option", { hidden: true })).toHaveLength(
      6,
    );
    await userEvent.click(
      await screen.findByTestId("claim-reviews-sort-option-submitted-desc"),
    );
    await waitFor(() =>
      expect(fixtures.inputs.at(-1)).toMatchObject({
        sort: "submitted-desc",
        cursor: undefined,
      }),
    );

    await chooseOption("claim-reviews-page-size", "100");
    await waitFor(() =>
      expect(fixtures.inputs.at(-1)).toMatchObject({
        pageSize: 100,
        cursor: undefined,
      }),
    );

    await chooseOption("claim-reviews-partner-filter", "partner-a");
    await waitFor(() =>
      expect(fixtures.inputs.at(-1)).toMatchObject({
        partnerOrganizationId: "partner-a",
        cursor: undefined,
      }),
    );
  });

  it("separates the empty queue from filtered no-match results and clears filters", async () => {
    fixtures.query.mockResolvedValue({
      rows: [],
      metrics: { whole: zeroMetrics, filtered: zeroMetrics },
      partnerOptions: [],
    });
    const emptyRender = renderContext();
    expect(await screen.findByTestId("claim-reviews-empty")).toBeInTheDocument();
    expect(screen.queryByTestId("claim-reviews-empty-page")).toBeNull();
    expect(screen.queryByTestId("claim-reviews-no-matches")).toBeNull();
    expect(screen.queryByTestId("claim-reviews-clear-filters")).toBeNull();
    expect(screen.queryByTestId("claim-reviews-first-page")).toBeNull();
    emptyRender.unmount();

    const onUrlUpdate = vi.fn();
    fixtures.query.mockResolvedValue({
      rows: [],
      metrics: {
        whole: { claimCount: 2, projectCount: 2, partnerOrganizationCount: 2 },
        filtered: zeroMetrics,
      },
      partnerOptions: [],
    });
    renderContext({ searchParams: "?search=unmatched", onUrlUpdate });
    expect(
      await screen.findByTestId("claim-reviews-no-matches"),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("claim-reviews-empty")).toBeNull();
    expect(screen.queryByTestId("claim-reviews-empty-page")).toBeNull();
    expect(screen.queryByTestId("claim-reviews-first-page")).toBeNull();
    await userEvent.click(screen.getByTestId("claim-reviews-clear-filters"));
    expect(onUrlUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({ queryString: "" }),
    );
  });

  it("keeps an empty cursor page distinct from an empty queue and resets to the first page", async () => {
    const onUrlUpdate = vi.fn();
    fixtures.query.mockResolvedValue({
      rows: [],
      metrics: {
        whole: { claimCount: 5, projectCount: 3, partnerOrganizationCount: 2 },
        filtered: {
          claimCount: 3,
          projectCount: 2,
          partnerOrganizationCount: 1,
        },
      },
      partnerOptions: fixtures.data.partnerOptions,
    });
    renderContext({
      searchParams: "?search=forest&cursor=cursor-token",
      onUrlUpdate,
    });

    expect(
      await screen.findByTestId("claim-reviews-empty-page"),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("claim-reviews-empty")).toBeNull();
    expect(screen.queryByTestId("claim-reviews-no-matches")).toBeNull();
    expect(screen.getByTestId("claim-reviews-count")).toHaveAttribute(
      "data-count",
      "3",
    );
    expect(screen.getByTestId("claim-reviews-clear-filters")).toBeInTheDocument();

    await userEvent.click(screen.getByTestId("claim-reviews-first-page"));
    await waitFor(() =>
      expect(fixtures.inputs.at(-1)).toMatchObject({
        search: "forest",
        cursor: undefined,
      }),
    );
    expect(onUrlUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        queryString: expect.stringContaining("search=forest"),
      }),
    );
    expect(onUrlUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        queryString: expect.not.stringContaining("cursor="),
      }),
    );
  });

  it("offers the first-page action when a cursor page is empty without active filters", async () => {
    const onUrlUpdate = vi.fn();
    fixtures.query
      .mockResolvedValueOnce({
        rows: [],
        metrics: {
          whole: { claimCount: 26, projectCount: 2, partnerOrganizationCount: 2 },
          filtered: {
            claimCount: 26,
            projectCount: 2,
            partnerOrganizationCount: 2,
          },
        },
        partnerOptions: fixtures.data.partnerOptions,
      })
      .mockResolvedValue(fixtures.data);
    renderContext({ searchParams: "?cursor=cursor-token", onUrlUpdate });

    expect(
      await screen.findByTestId("claim-reviews-empty-page"),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("claim-reviews-empty")).toBeNull();
    expect(screen.queryByTestId("claim-reviews-clear-filters")).toBeNull();
    expect(screen.getByTestId("claim-reviews-first-page")).toBeInTheDocument();

    await userEvent.click(screen.getByTestId("claim-reviews-first-page"));
    await waitFor(() =>
      expect(fixtures.inputs.at(-1)).toMatchObject({
        search: undefined,
        partnerOrganizationId: undefined,
        cursor: undefined,
      }),
    );
    expect(onUrlUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({ queryString: "" }),
    );
    expect(await screen.findAllByTestId("claim-review-row")).toHaveLength(2);
  });

  it("shows a retryable error state when the queue lookup fails", async () => {
    fixtures.query
      .mockReset()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(fixtures.data);
    renderContext();

    const alert = await screen.findByRole("alert");
    expect(screen.queryByTestId("claim-review-row")).toBeNull();
    await userEvent.click(within(alert).getByRole("button"));
    expect(await screen.findAllByTestId("claim-review-row")).toHaveLength(2);
  });
});
