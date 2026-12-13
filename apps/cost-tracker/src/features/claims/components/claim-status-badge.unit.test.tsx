import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { renderWithMessages } from "@/__tests__/render-with-messages";
import { ClaimStatusBadge } from "@/features/claims/components/claim-status-badge";

describe("ClaimStatusBadge", () => {
  it.each([
    null,
    "in_preparation",
    "submitted",
    "correction_requested",
    "approved",
    "rejected",
    "paid",
  ] as const)("renders %s", (status) => {
    renderWithMessages(<ClaimStatusBadge status={status} />);
    const badge = screen.getByTestId("claim-status");
    const expected = status ?? "in_preparation";
    expect(badge).toHaveAttribute("data-variant", "claim-state");
    expect(badge).toHaveAttribute("data-status", expected);
    expect(badge).toHaveAttribute("data-claim-status", expected);
  });

  it("does not expose a status while loading", () => {
    renderWithMessages(<ClaimStatusBadge loading status={null} />);
    expect(screen.getByTestId("loading-skeleton")).toBeInTheDocument();
    expect(screen.queryByTestId("claim-status")).not.toBeInTheDocument();
  });
});
