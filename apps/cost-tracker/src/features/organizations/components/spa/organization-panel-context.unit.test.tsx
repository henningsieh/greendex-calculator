import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import {
  OrganizationPanelProvider,
  useOrganizationPanel,
} from "./organization-panel-context";

function PanelActions() {
  const panel = useOrganizationPanel()!;
  return (
    <div data-shell="workspace" data-panel="closed">
      <main data-shell-region="work" data-testid="work" tabIndex={-1}>
        <button
          type="button"
          data-testid="first"
          onClick={(event) =>
            panel.open(
              { kind: "settings", organizationId: "org-a" },
              event.currentTarget,
            )
          }
        >
          Settings
        </button>
        <button
          type="button"
          data-testid="second"
          onClick={(event) =>
            panel.open(
              {
                kind: "invite",
                organizationId: "org-a",
                membershipRole: "owner",
              },
              event.currentTarget,
            )
          }
        >
          Invite
        </button>
      </main>
      <aside data-shell-panel="workspace" data-testid="panel" tabIndex={-1}>
        <button type="button" data-testid="close" onClick={() => panel.close()}>
          Close
        </button>
      </aside>
    </div>
  );
}

function renderPanel() {
  render(
    <OrganizationPanelProvider>
      <PanelActions />
    </OrganizationPanelProvider>,
  );
  return screen.getByTestId<HTMLButtonElement>("first");
}

it("returns focus to the opener when it remains focusable", () => {
  const opener = renderPanel();
  fireEvent.click(opener);
  fireEvent.click(screen.getByTestId("close"));
  expect(opener).toHaveFocus();
});

it.each(["disabled", "hidden"] as const)(
  "focuses the work region when the connected opener is %s",
  (unavailable) => {
    const opener = renderPanel();
    fireEvent.click(opener);
    opener[unavailable] = true;
    fireEvent.click(screen.getByTestId("close"));
    expect(screen.getByTestId("work")).toHaveFocus();
  },
);

it("retries focus restoration if the opener becomes focusable again", () => {
  vi.useFakeTimers();
  try {
    const opener = renderPanel();
    fireEvent.click(opener);
    opener.disabled = true;
    fireEvent.click(screen.getByTestId("close"));
    expect(screen.getByTestId("work")).toHaveFocus();
    opener.disabled = false;
    void act(() => vi.advanceTimersByTime(250));
    expect(opener).toHaveFocus();
  } finally {
    vi.useRealTimers();
  }
});

it("does not steal focus from a new action during a pending restore", () => {
  vi.useFakeTimers();
  try {
    const opener = renderPanel();
    fireEvent.click(opener);
    opener.disabled = true;
    fireEvent.click(screen.getByTestId("close"));
    fireEvent.click(screen.getByTestId("second"));
    opener.disabled = false;
    void act(() => vi.advanceTimersByTime(250));
    expect(screen.getByTestId("panel")).toHaveFocus();
  } finally {
    vi.useRealTimers();
  }
});
