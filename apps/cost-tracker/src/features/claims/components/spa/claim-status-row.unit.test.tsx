import { claimStatusEnum } from "@greendex/database/schema";
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { renderWithMessages } from "@/__tests__/render-with-messages";
import { ClaimStatusRow } from "@/features/claims/components/spa/claim-status-row";

describe("ClaimStatusRow", () => {
  it.each([null, ...claimStatusEnum.enumValues])("renders %s", (status) => {
    renderWithMessages(<ClaimStatusRow status={status} />);
    expect(screen.getByTestId("claim-status")).toHaveAttribute(
      "data-status",
      status ?? "in_preparation",
    );
  });
});
