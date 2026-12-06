import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { renderWithMessages as render } from "@/__tests__/render-with-messages";

import { PartnerGuideDialog } from "./partner-guide-dialog";

describe("PartnerGuideDialog", () => {
  it("opens the three-step guide from the info trigger", async () => {
    const user = userEvent.setup();
    render(<PartnerGuideDialog />);
    await user.click(await screen.findByTestId("partner-guide-trigger"));
    const dialog = await screen.findByTestId("partner-guide-dialog");
    expect(dialog).toBeInTheDocument();
    expect(dialog.querySelectorAll("li")).toHaveLength(3);
  });

  it("returns keyboard focus to the same trigger after the action slot resolves", async () => {
    const user = userEvent.setup();
    const view = render(<PartnerGuideDialog />);
    const guide = screen.getByRole("button");
    await user.tab();
    expect(guide).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(await screen.findByRole("dialog")).toBeVisible();

    view.rerender(
      <PartnerGuideDialog>
        <button type="button">Invite</button>
      </PartnerGuideDialog>,
    );
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByTestId("partner-guide-trigger")).toBe(guide);
    expect(guide).toHaveFocus();
  });
});
