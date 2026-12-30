import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { renderWithMessages as render } from "@/__tests__/render-with-messages";
import { ClaimPanelEmpty } from "@/features/claims/components/spa/claim-panel-empty";

describe("Claim Panel empty state", () => {
  it("renders the empty workspace panel without a selected Claim", () => {
    render(<ClaimPanelEmpty />);

    expect(screen.getByTestId("claim-reviews-panel-empty")).toBeInTheDocument();
  });
});
