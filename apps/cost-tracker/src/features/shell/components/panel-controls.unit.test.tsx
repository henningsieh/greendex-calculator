import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button } from "@ui-sdk/react/button";
import { expect, it } from "vitest";

import { renderWithMessages } from "@/__tests__/render-with-messages";
import {
  PanelControls,
  PanelOpenTrigger,
} from "@/features/shell/components/panel-controls";
import { SidePanel } from "@/features/shell/components/side-panel";

it("renders a controls-only SidePanel header", () => {
  const { container } = renderWithMessages(
    <SidePanel
      scope="workspace"
      label="Current workspace"
      controls={<Button data-testid="panel-control" />}
    >
      Body
    </SidePanel>,
  );

  expect(container.querySelector("[data-shell-region=panel]")).toHaveAttribute(
    "aria-label",
    "Current workspace",
  );
  expect(
    container.querySelector("[data-shell-region=panel] > header"),
  ).toContainElement(screen.getByTestId("panel-control"));
  expect(container.querySelector("[data-shell-region=panel] h2")).toBeNull();
});

it("uses contextual panel and control labels without changing the generic default", async () => {
  const user = userEvent.setup();
  const fixture = {
    shell: {
      panel: {
        projectClose: "fixture:project-close",
        projectExpand: "fixture:project-expand",
        projectResize: "fixture:project-resize",
        projectRestore: "fixture:project-restore",
        close: "fixture:close",
        expand: "fixture:expand",
        resize: "fixture:resize",
        restore: "fixture:restore",
      },
    },
  };

  renderWithMessages(
    <div data-shell="region" data-panel="open" data-panel-expanded="false">
      <PanelOpenTrigger label="fixture:open" />
      <PanelControls
        labels={{
          close: "panel.projectClose",
          expand: "panel.projectExpand",
          resize: "panel.projectResize",
          restore: "panel.projectRestore",
        }}
      />
    </div>,
    { messages: fixture },
  );

  expect(screen.getByTestId("shell-panel-open")).toHaveAccessibleName(/\S/);
  expect(screen.getByTestId("shell-panel-close")).toHaveAccessibleName(
    "fixture:project-close",
  );
  const separator = screen.getByRole("separator");
  const expand = screen.getByTestId("shell-panel-expand");
  expect(separator).toHaveAccessibleName(/\S/);
  expect(expand).toHaveAccessibleName(/\S/);
  expect(separator).toHaveAccessibleName("fixture:project-resize");
  expect(separator).not.toHaveAccessibleName(
    expand.getAttribute("aria-label") ?? "",
  );
  expect(expand).toHaveAccessibleName("fixture:project-expand");
  await user.click(screen.getByTestId("shell-panel-expand"));
  expect(screen.getByTestId("shell-panel-expand")).toHaveAccessibleName(
    "fixture:project-restore",
  );
  expect(screen.getByTestId("shell-panel-open")).toHaveAttribute(
    "aria-label",
    "fixture:open",
  );
});
