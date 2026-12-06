import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { Suspense } from "react";
import { describe, expect, it, vi } from "vitest";

import { renderWithMessages as render } from "@/__tests__/render-with-messages";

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
    ],
    metrics: {
      whole: { claimCount: 1, projectCount: 1, partnerOrganizationCount: 1 },
      filtered: { claimCount: 1, projectCount: 1, partnerOrganizationCount: 1 },
    },
    partnerOptions: [{ id: "partner-a", name: "Partner A" }],
  };
  return {
    data,
    inputs: [] as { search?: string }[],
    query: vi.fn<() => Promise<typeof data>>(),
  };
});

vi.mock("@/lib/orpc/orpc", () => ({
  orpcQuery: {
    claims: {
      listReviewQueue: {
        queryOptions: ({ input }: { input: { search?: string } }) => {
          fixtures.inputs.push(input);
          return {
            queryKey: ["claims", "review-queue", input],
            queryFn: fixtures.query,
          };
        },
      },
    },
  },
}));

import { ClaimReviewQueue } from "@/features/claims/components/claim-review-queue";

function renderQueue(searchParams = "", onUrlUpdate = vi.fn()) {
  return render(
    <NuqsTestingAdapter
      hasMemory
      searchParams={searchParams}
      onUrlUpdate={onUrlUpdate}
    >
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <Suspense fallback={<p>Loading</p>}>
          <ClaimReviewQueue />
        </Suspense>
      </QueryClientProvider>
    </NuqsTestingAdapter>,
  );
}

describe("Host submitted Claim queue", () => {
  const emptyMetrics = {
    claimCount: 0,
    projectCount: 0,
    partnerOrganizationCount: 0,
  };

  it("shows labelled filters without enabling actions or publishing counts before data arrives", async () => {
    const pending = Promise.withResolvers<typeof fixtures.data>();
    fixtures.query.mockReset().mockReturnValue(pending.promise);
    renderQueue();

    expect(await screen.findByRole("status")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2 })).toBeVisible();
    const search = screen.getByRole("textbox");
    const filters = screen.getAllByRole("combobox");
    expect(filters).toHaveLength(3);
    for (const control of [search, ...filters]) {
      expect(control).toBeDisabled();
      expect(control).toHaveAccessibleName();
    }
    expect(screen.queryByTestId("claim-queue-results")).not.toBeInTheDocument();
    expect(screen.queryByTestId("claim-queue-metrics")).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.queryByTestId("review-queue-empty")).not.toBeInTheDocument();
    expect(screen.queryByTestId("claim-status")).not.toBeInTheDocument();
    expect(screen.queryByTestId("refresh-claim-queue")).not.toBeInTheDocument();
    expect(screen.queryByTestId("next-claim-page")).not.toBeInTheDocument();

    pending.resolve(fixtures.data);
    const ready = await screen.findByTestId("review-queue");
    expect(within(ready).getByRole("textbox")).toBeEnabled();
    const results = within(ready).getByTestId("claim-queue-results");
    expect(results).not.toContainElement(
      within(ready).getByRole("heading", { level: 2 }),
    );
    expect(results).not.toContainElement(within(ready).getByRole("textbox"));
    expect(results).not.toContainElement(
      within(ready).getByTestId("refresh-claim-queue"),
    );
    const readyMetrics = within(results).getByTestId("claim-queue-metrics");
    expect(readyMetrics.querySelectorAll("dt")).toHaveLength(3);
    expect(within(readyMetrics).queryByTestId("loading-skeleton")).toBeNull();
    expect(within(results).getAllByTestId("claim-status")).toHaveLength(2);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(within(results).getByTestId("next-claim-page")).toBeDisabled();
    expect(screen.queryByTestId("previous-claim-page")).not.toBeInTheDocument();

    const refresh = screen.getByTestId("refresh-claim-queue");
    const refreshed = Promise.withResolvers<typeof fixtures.data>();
    fixtures.query.mockReturnValue(refreshed.promise);
    expect(refresh).toBeEnabled();
    expect(refresh).toHaveAccessibleName();
    await userEvent.click(refresh);
    await waitFor(() => expect(refresh).toBeDisabled());
    expect(screen.getByTestId("review-claim-one")).toBeVisible();
    refreshed.resolve(fixtures.data);
    await waitFor(() => expect(refresh).toBeEnabled());
  });

  it("requests the queue from the first typed character", async () => {
    fixtures.query.mockReset().mockResolvedValue(fixtures.data);
    fixtures.inputs.length = 0;
    renderQueue();

    await screen.findByTestId("review-queue");
    await userEvent.type(screen.getByTestId("claim-queue-search"), "c");

    await waitFor(() =>
      expect(fixtures.inputs.some((input) => input.search === "c")).toBe(true),
    );
  });

  it("renders submitted Claims with a direct review link", async () => {
    fixtures.query.mockReset().mockResolvedValue(fixtures.data);
    renderQueue();
    expect(await screen.findByTestId("review-queue")).toBeTruthy();
    expect(await screen.findByTestId("review-claim-one")).toHaveAttribute(
      "href",
      "/en-GB/partnerships/one/claim/review",
    );
  });

  it("keeps the Project and Claim card destinations independently focusable", async () => {
    fixtures.query.mockReset().mockResolvedValue(fixtures.data);
    renderQueue();

    expect(
      await screen.findByTestId("claim-column-header-claimReview"),
    ).toBeVisible();
    const cardLink = await screen.findByTestId("review-claim-one-card");
    expect(cardLink).toHaveAttribute(
      "href",
      "/en-GB/partnerships/one/claim/review",
    );
    expect(cardLink).toHaveAccessibleName();
    const projectLink = screen.getByTestId("claim-project-one-card");
    expect(projectLink).toHaveAttribute("href", "/en-GB/projects/project-one");
    expect(projectLink).toHaveAccessibleName();
    projectLink.focus();
    expect(projectLink).toHaveFocus();
    cardLink.focus();
    expect(cardLink).toHaveFocus();
  });

  it("renders one empty state when no Claim awaits review", async () => {
    fixtures.query.mockReset().mockResolvedValue({
      rows: [],
      metrics: {
        whole: emptyMetrics,
        filtered: emptyMetrics,
      },
      partnerOptions: [],
    });
    renderQueue();
    const empty = await screen.findByTestId("review-queue-empty");
    expect(empty.querySelector('[data-message="emptyTitle"]')).toBeVisible();
    expect(within(empty).queryByTestId("claim-queue-clear-filters")).toBeNull();
  });

  it("explains when filters hide pending Claims and offers to clear them", async () => {
    const unfiltered = Promise.withResolvers<typeof fixtures.data>();
    fixtures.query
      .mockReset()
      .mockReturnValue(unfiltered.promise)
      .mockResolvedValueOnce({
        rows: [],
        metrics: {
          whole: { claimCount: 1, projectCount: 1, partnerOrganizationCount: 1 },
          filtered: emptyMetrics,
        },
        partnerOptions: [],
      });
    const onUrlUpdate = vi.fn();
    renderQueue("?search=unmatched", onUrlUpdate);

    const empty = await screen.findByTestId("review-queue-empty");
    const results = screen.getByTestId("claim-queue-results");
    expect(results).toContainElement(empty);
    expect(within(results).getByTestId("claim-queue-metrics")).toBeVisible();
    expect(within(results).queryByTestId("next-claim-page")).toBeNull();
    expect(empty.querySelector('[data-message="noMatchesTitle"]')).toBeVisible();
    await userEvent.click(within(empty).getByTestId("claim-queue-clear-filters"));
    expect(onUrlUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ queryString: "" }),
    );
    expect(screen.queryByTestId("claim-queue-results")).toBeNull();
    unfiltered.resolve(fixtures.data);
    const ready = await screen.findByTestId("claim-queue-results");
    expect(within(ready).getByTestId("review-claim-one")).toBeVisible();
    expect(within(ready).getByTestId("claim-queue-metrics")).toBeVisible();
  });
});
