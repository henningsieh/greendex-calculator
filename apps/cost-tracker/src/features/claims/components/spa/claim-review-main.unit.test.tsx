import { ORPCError } from "@orpc/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithMessages as render } from "@/__tests__/render-with-messages";
import {
  ClaimReviewMain,
  ClaimReviewsIndex,
} from "@/features/claims/components/spa/claim-review-main";
import type { Outputs } from "@/lib/orpc/router";

type Details = Outputs["claims"]["getReviewDetails"];
type Claim = NonNullable<Outputs["claims"]["getDraft"]>;

const details: Details = {
  projectId: "project-one",
  projectName: "Forest Workshop",
  organizationName: "Partner Organization",
  hostingOrganizationName: "Hosting Organization",
  payoutAccount: {
    accountHolder: "Partner Organization",
    iban: "DE89370400440532013000",
    bic: "COBADEFFXXX",
  },
  entries: [],
  journeys: [],
  reimbursementAmountEur: "160.00",
};
const claim: Claim = {
  id: "claim-one",
  partnershipId: "partnership-one",
  reimbursementAmountEur: "160.00",
  status: "submitted",
};

const fixtures = vi.hoisted(() => ({
  inputs: [] as { kind: "details" | "draft"; partnershipId: string }[],
  details: vi.fn(),
  draft: vi.fn(),
}));

vi.mock("@/lib/orpc/orpc", () => ({
  orpcQuery: {
    claims: {
      getReviewDetails: {
        queryOptions: ({ input }: { input: { partnershipId: string } }) => {
          fixtures.inputs.push({
            kind: "details",
            partnershipId: input.partnershipId,
          });
          return {
            queryKey: ["claims", "review-details", input.partnershipId],
            queryFn: () => fixtures.details(),
          };
        },
      },
      getDraft: {
        queryOptions: ({ input }: { input: { partnershipId: string } }) => {
          fixtures.inputs.push({
            kind: "draft",
            partnershipId: input.partnershipId,
          });
          return {
            queryKey: ["claims", "draft", input.partnershipId],
            queryFn: () => fixtures.draft(),
          };
        },
      },
    },
  },
}));

function renderMain(partnershipId: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ClaimReviewMain partnershipId={partnershipId} />
    </QueryClientProvider>,
  );
}

describe("Claim Reviews main states", () => {
  beforeEach(() => {
    fixtures.inputs.length = 0;
    fixtures.details.mockReset().mockResolvedValue(details);
    fixtures.draft.mockReset().mockResolvedValue(claim);
  });

  it("renders the index empty state without a selected Claim", () => {
    render(<ClaimReviewsIndex />);

    expect(screen.getByTestId("claim-reviews-index")).toBeInTheDocument();
    expect(screen.queryByTestId("claim-review-main")).toBeNull();
    expect(screen.queryByTestId("claim-document")).toBeNull();
  });

  it("shows a skeleton while the selected Claim loads", async () => {
    const pendingDetails = Promise.withResolvers<Details>();
    const pendingDraft = Promise.withResolvers<Claim | null>();
    fixtures.details.mockReturnValue(pendingDetails.promise);
    fixtures.draft.mockReturnValue(pendingDraft.promise);
    renderMain("partnership-one");

    expect(screen.getByTestId("claim-review-main")).toBeInTheDocument();
    expect(screen.getByTestId("claim-review-back")).toHaveAttribute(
      "href",
      "/en-GB/app/claim-reviews",
    );
    expect(screen.getByTestId("claim-reviews-main-skeleton")).toBeInTheDocument();
    expect(screen.queryByTestId("claim-document")).toBeNull();
    expect(fixtures.inputs).toEqual(
      expect.arrayContaining([
        { kind: "details", partnershipId: "partnership-one" },
        { kind: "draft", partnershipId: "partnership-one" },
      ]),
    );

    pendingDetails.resolve(details);
    pendingDraft.resolve(claim);
    expect(await screen.findByTestId("claim-document")).toHaveAttribute(
      "data-partnership-id",
      "partnership-one",
    );
    expect(screen.getByTestId("claim-status-badge")).toHaveAttribute(
      "data-status",
      "submitted",
    );
  });

  it("replaces the selected Claim content when the partnership changes", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const view = (partnershipId: string) => (
      <QueryClientProvider client={client}>
        <ClaimReviewMain partnershipId={partnershipId} />
      </QueryClientProvider>
    );
    const { rerender } = render(view("partnership-one"));
    expect(await screen.findByTestId("claim-document")).toHaveAttribute(
      "data-partnership-id",
      "partnership-one",
    );

    const pendingDetails = Promise.withResolvers<Details>();
    const pendingDraft = Promise.withResolvers<Claim | null>();
    fixtures.details.mockReturnValue(pendingDetails.promise);
    fixtures.draft.mockReturnValue(pendingDraft.promise);
    fixtures.inputs.length = 0;
    rerender(view("partnership-two"));
    expect(screen.getByTestId("claim-reviews-main-skeleton")).toBeInTheDocument();
    expect(screen.queryByTestId("claim-document")).toBeNull();
    expect(fixtures.inputs).toEqual(
      expect.arrayContaining([
        { kind: "details", partnershipId: "partnership-two" },
        { kind: "draft", partnershipId: "partnership-two" },
      ]),
    );
    pendingDetails.resolve({ ...details, projectName: "River Workshop" });
    pendingDraft.resolve({
      ...claim,
      partnershipId: "partnership-two",
      status: "approved",
    });
    expect(await screen.findByTestId("claim-document")).toHaveAttribute(
      "data-partnership-id",
      "partnership-two",
    );
  });

  it("shows a retryable unavailable state when the selected Claim cannot load", async () => {
    const failure = new Error("offline");
    fixtures.details
      .mockReset()
      .mockRejectedValueOnce(failure)
      .mockResolvedValueOnce(details);
    renderMain("partnership-one");

    const alert = await screen.findByRole("alert");
    expect(screen.queryByTestId("claim-document")).toBeNull();
    await userEvent.click(within(alert).getByRole("button"));
    expect(await screen.findByTestId("claim-document")).toBeInTheDocument();
    expect(alert).not.toBeInTheDocument();
  });

  it("fails closed for a draft or out-of-scope Claim without showing facts", async () => {
    fixtures.details.mockRejectedValueOnce(
      new ORPCError("CONFLICT", {
        message: "No submitted Claim is available for review.",
        data: { reason: "CLAIM_REVIEW_UNAVAILABLE" },
      }),
    );
    renderMain("partnership-one");

    const alert = await screen.findByRole("alert");
    expect(alert).toBeInTheDocument();
    expect(alert).toHaveAttribute("data-testid", "claim-review-main-unavailable");
    expect(screen.queryByTestId("claim-document")).toBeNull();
    expect(screen.queryByTestId("claim-amount")).toBeNull();
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
  });

  it.each([
    {
      name: "the unknown or foreign Partnership",
      code: "NOT_FOUND" as const,
      reason: "PROJECT_PARTNERSHIP_NOT_FOUND",
    },
    {
      name: "the out-of-scope reviewer",
      code: "FORBIDDEN" as const,
      reason: "HOSTING_CLAIM_REVIEW_REQUIRED",
    },
  ])("shows the safe unavailable state for $name", async ({ code, reason }) => {
    const error = () => new ORPCError(code, { data: { reason } });
    fixtures.details.mockRejectedValueOnce(error());
    fixtures.draft.mockRejectedValueOnce(error());
    renderMain("partnership-one");

    expect(
      await screen.findByTestId("claim-review-main-unavailable"),
    ).toBeVisible();
    expect(screen.queryByTestId("claim-document")).toBeNull();
    expect(screen.queryByTestId("claim-amount")).toBeNull();
  });

  it("keeps the selected Claim facts when the draft is absent", async () => {
    fixtures.draft.mockResolvedValueOnce(null);
    renderMain("partnership-one");

    expect(await screen.findByTestId("claim-document")).toBeInTheDocument();
    expect(screen.getByTestId("claim-status-badge")).toHaveAttribute(
      "data-status",
      "in_preparation",
    );
    expect(screen.getByTestId("claim-amount")).toHaveAttribute(
      "data-amount",
      "160.00",
    );
  });
});
