import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { renderWithMessages as render } from "@/__tests__/render-with-messages";

vi.mock("@/features/claims/components/spa/claim-review-panel", () => ({
  ClaimReviewPanel: ({ partnershipId }: { partnershipId: string }) => (
    <div data-partnership-id={partnershipId} data-testid="claim-review-panel" />
  ),
}));
vi.mock("@/features/claims/components/spa/claim-panel-empty", () => ({
  ClaimPanelEmpty: () => <div data-testid="claim-panel-empty" />,
}));

import { ClaimPanelFrame } from "@/features/claims/components/spa/claim-panel-frame";

describe("Claim Panel Frame", () => {
  it("renders the registered Claim Review panel for the selected Partnership", () => {
    const { container } = render(
      <ClaimPanelFrame partnershipId="partnership-one" />,
    );

    const frame = container.querySelector("[data-claim-panel]");
    expect(frame).toHaveAttribute("data-claim-panel", "review");
    expect(frame).toHaveAttribute("data-claim-panel-label", "review.title");
    expect(frame).toHaveClass("space-y-4");
    expect(screen.getByTestId("claim-review-panel")).toHaveAttribute(
      "data-partnership-id",
      "partnership-one",
    );
  });

  it("renders the empty panel without a Partnership selection", () => {
    render(<ClaimPanelFrame partnershipId={null} />);
    expect(screen.getByTestId("claim-panel-empty")).toBeInTheDocument();
    expect(screen.queryByTestId("claim-review-panel")).toBeNull();
  });
});
