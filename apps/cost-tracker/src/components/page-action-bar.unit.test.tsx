import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { renderWithMessages as render } from "@/__tests__/render-with-messages";
import {
  PageActionBar,
  visiblePageActionCount,
} from "@/components/page-action-bar";
import type {
  PageAction,
  PageActionTrigger,
} from "@/components/page-action-bar/types";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("page actions", () => {
  it.each([
    [300, 3],
    [270, 2],
    [175, 1],
    [70, 1],
  ])("fits an ordered prefix in %ipx", (available, count) => {
    expect(visiblePageActionCount([75, 110, 95], available, 64, 8)).toBe(count);
  });

  it.each([2, 3])(
    "keeps the primary mounted and moves focus across the overflow boundary with %i actions",
    async (count) => {
      let available = 300;
      let measure: () => void = () => undefined;
      vi.stubGlobal(
        "ResizeObserver",
        class {
          constructor(private readonly update: () => void) {}
          observe(element: HTMLElement) {
            if (element.dataset.testid === "page-action-bar")
              measure = this.update;
          }
          unobserve() {}
          disconnect() {}
        },
      );
      vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
        function (this: HTMLElement) {
          const width =
            this.dataset.testid === "page-action-bar"
              ? available
              : this.hasAttribute("inert")
                ? count === 2
                  ? 200
                  : 344
                : 80;
          return new DOMRect(0, 0, width, 40);
        },
      );
      const actions: PageAction[] = [
        {
          kind: "command",
          id: "secondary",
          label: "Archivieren",
          onSelect: vi.fn(),
        },
        {
          kind: "command",
          id: "primary",
          label: "Einladen",
          primary: true,
          onSelect: vi.fn(),
        },
      ];
      if (count === 3) {
        actions.push({
          kind: "command",
          id: "third",
          label: "Zuweisen",
          onSelect: vi.fn(),
        });
      }
      render(<PageActionBar actions={actions} />);
      const primary = screen.getByTestId("primary");
      const secondary = screen.getByTestId("secondary");
      secondary.focus();
      available = 180;
      act(() => measure());

      expect(screen.getByTestId("primary")).toBe(primary);
      expect(secondary).not.toBeInTheDocument();
      const more = screen.getByTestId("page-actions-more");
      expect(more).toHaveFocus();
      await userEvent.keyboard("{ArrowDown}");
      const menuAction = await screen.findByTestId("secondary");
      expect(menuAction).toHaveFocus();

      available = 300;
      act(() => measure());
      expect(more).not.toBeInTheDocument();
      expect(screen.getByTestId("secondary")).toHaveFocus();
      expect(screen.getByTestId("primary")).toBe(primary);
    },
  );

  it("omits an empty bar and leaves a single wide action directly usable", async () => {
    const select = vi.fn((resolveTrigger: PageActionTrigger) => resolveTrigger());
    const view = render(<PageActionBar actions={[]} />);
    expect(screen.queryByTestId("page-action-bar")).not.toBeInTheDocument();

    view.rerender(
      <PageActionBar
        actions={[
          {
            kind: "command",
            id: "archive",
            label: "Archivieren",
            onSelect: select,
          },
        ]}
      />,
    );
    const bar = screen.getByTestId("page-action-bar");
    const action = within(bar).getByRole("button");
    await userEvent.click(action);
    expect(select).toHaveReturnedWith(action);
  });
});
