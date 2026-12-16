import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button } from "@ui-sdk/react/button";
import { expect, it, vi } from "vitest";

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
  renderWithMessages(
    <div data-shell="region" data-panel="open" data-panel-expanded="false">
      <PanelOpenTrigger label="Open current project" />
      <PanelControls
        labels={{
          close: "panel.projectClose",
          expand: "panel.projectExpand",
          resize: "panel.projectResize",
          restore: "panel.projectRestore",
        }}
      />
    </div>,
    { locale: "de" },
  );

  expect(screen.getByTestId("shell-panel-open")).toHaveAccessibleName(
    "Open current project",
  );
  expect(screen.getByTestId("shell-panel-close")).toHaveAccessibleName(
    "Projekt schließen",
  );
  const separator = screen.getByRole("separator");
  const expand = screen.getByTestId("shell-panel-expand");
  expect(separator).toHaveAccessibleName(/\S/);
  expect(expand).toHaveAccessibleName(/\S/);
  expect(separator).not.toHaveAccessibleName(
    expand.getAttribute("aria-label") ?? "",
  );
  expect(separator).toHaveAccessibleName("Projektgröße ändern");
  await user.click(screen.getByTestId("shell-panel-expand"));
  expect(screen.getByTestId("shell-panel-expand")).toHaveAccessibleName(
    "Projekt verkleinern",
  );
});

it("uses the localized opener label and delegates to the owning panel", async () => {
  const user = userEvent.setup();
  const open = vi.fn();
  const labelKey = "panel.settingsOpen";
  const { container } = renderWithMessages(
    <div data-shell="settings" data-panel="closed">
      <PanelOpenTrigger labelKey={labelKey} onOpen={open} />
    </div>,
    { locale: "de" },
  );
  const trigger = screen.getByRole("button");
  expect(trigger).toHaveAccessibleName(/\S/);
  expect(trigger).not.toHaveAccessibleName(labelKey);
  await user.keyboard("{Tab}{Enter}");
  expect(open).toHaveBeenCalledExactlyOnceWith(trigger);
  expect(container.firstElementChild).toHaveAttribute("data-panel", "closed");
});
