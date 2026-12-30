import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithMessages } from "@/__tests__/render-with-messages";
import type { Project } from "@/features/participations/components/spa/workspace-data";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
vi.mock("@/features/participations/components/spa/workspace-data", () => ({
  useProject: () => ({
    data: {
      id: "project",
      name: "Workshop",
      relationship: "partner",
      archived: false,
    } as Project,
  }),
}));
vi.mock("@/features/shell/panel-registry", () => {
  const panels = [
    {
      id: "people",
      scope: "project",
      panelClassName: "space-y-4",
      label: () => ({ key: "panel.participants" }),
      render: () => <div data-testid="people-panel" />,
    },
    {
      id: "claim",
      scope: "project",
      panelClassName: "min-w-0",
      label: () => ({ key: "panel.claim" }),
      render: () => <div data-testid="claim-panel" />,
    },
    {
      id: "manage",
      scope: "project",
      panelClassName: "space-y-3",
      label: () => ({ key: "panel.manage" }),
      render: () => <div data-testid="manage-panel" />,
    },
  ];
  return {
    resolvePanels: () => panels,
    resolvePanelSelection: (
      available: typeof panels,
      saved: string | undefined,
    ) => (available.find((panel) => panel.id === saved) ?? available[0])?.id,
  };
});

import { ProjectPanel } from "@/features/projects/components/spa/project-panel";

async function renderPanel() {
  await act(async () => {
    renderWithMessages(
      <ProjectPanel params={Promise.resolve({ id: "project" })} />,
    );
  });
}

beforeEach(() => {
  document.cookie = "panel_selection_project=; Path=/; Max-Age=0";
  window.history.replaceState(null, "", "/en-GB/app/projects/project");
});

afterEach(() => {
  document.cookie = "panel_selection_project=; Path=/; Max-Age=0";
  window.history.replaceState(null, "", "/");
});

describe("Project panel query cleanup", () => {
  it("preserves the existing People deep-link query when switching tabs", async () => {
    window.history.replaceState(
      null,
      "",
      "/en-GB/app/projects/project?panel=people",
    );
    const user = userEvent.setup();
    await renderPanel();
    expect(await screen.findByTestId("people-panel")).toBeVisible();

    await user.click(screen.getByTestId("manage-tab"));

    expect(await screen.findByTestId("manage-panel")).toBeVisible();
    expect(window.location.search).toBe("?panel=people");
  });

  it("clears a one-off Claim panel query after switching tabs", async () => {
    window.history.replaceState(
      null,
      "",
      "/en-GB/app/projects/project?panel=claim",
    );
    const user = userEvent.setup();
    await renderPanel();
    expect(await screen.findByTestId("claim-panel")).toBeVisible();

    await user.click(screen.getByTestId("manage-tab"));

    expect(await screen.findByTestId("manage-panel")).toBeVisible();
    expect(window.location.search).toBe("");
  });
});
