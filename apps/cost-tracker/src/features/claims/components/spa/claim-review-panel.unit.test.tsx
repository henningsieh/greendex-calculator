import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { renderWithMessages as render } from "@/__tests__/render-with-messages";
import { ClaimPanelEmpty } from "@/features/claims/components/spa/claim-panel-empty";
import { ClaimReviewPanel } from "@/features/claims/components/spa/claim-review-panel";

describe("Claim Review panel", () => {
  it("renders the registered read-only placeholder without decision controls", () => {
    render(<ClaimReviewPanel partnershipId="partnership-one" />);

    const panel = screen.getByTestId("claim-review-panel-placeholder");
    expect(panel).toHaveAttribute("data-panel-id", "review");
    expect(panel).toHaveAttribute("data-partnership-id", "partnership-one");
    expect(screen.getByRole("heading", { level: 2 })).toHaveAttribute(
      "data-message",
      "review.title",
    );
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("form")).toBeNull();
  });

  it("renders the empty workspace panel without a selected Claim", () => {
    render(<ClaimPanelEmpty />);

    expect(screen.getByTestId("claim-reviews-panel-empty")).toBeInTheDocument();
  });
});
