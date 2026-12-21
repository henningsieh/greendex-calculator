import { screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { renderWithMessages } from "@/__tests__/render-with-messages";

const route = vi.hoisted(() => ({
  destination: "projects",
  id: undefined as string | undefined,
  project: undefined as { id: string; name: string } | undefined,
}));
vi.mock("next/navigation", () => ({
  useSelectedLayoutSegment: () => route.destination,
  useParams: () => ({ id: route.id }),
}));
vi.mock("@/features/participations/components/spa/workspace-data", () => ({
  useProject: () => ({ data: route.project }),
}));

import { ShellWorkArea } from "./shell-work-area";

it("uses only the active Project and distinct destination contexts for controls", () => {
  const props = {
    workspaceTitle: "fixture",
    availability: {
      projects: true,
      claims: true,
      partners: true,
      organization: true,
    },
    panelStates: {
      projects: { open: true, width: 420, expanded: false },
      claims: { open: true, width: 420, expanded: false },
      partners: { open: true, width: 420, expanded: false },
      organization: { open: false, width: 420, expanded: false },
    },
    context: null,
    panel: null,
    children: null,
  };
  const { rerender } = renderWithMessages(<ShellWorkArea {...props} />);
  const panel = () => screen.getByRole("complementary");
  const close = () => screen.getByTestId("shell-panel-close");
  const neutral = panel().getAttribute("aria-label");
  const neutralClose = close().getAttribute("aria-label");
  route.id = "one";
  route.project = { id: "one", name: "Fixture Alpha" };
  rerender(<ShellWorkArea {...props} />);
  expect(panel()).toHaveAccessibleName(/Fixture Alpha/);
  expect(close()).toHaveAccessibleName(/Fixture Alpha/);
  const firstClose = close().getAttribute("aria-label");
  route.id = "two";
  rerender(<ShellWorkArea {...props} />);
  expect(panel()).toHaveAccessibleName(neutral ?? "");
  expect(close()).toHaveAccessibleName(neutralClose ?? "");
  route.project = { id: "two", name: "Fixture Beta" };
  rerender(<ShellWorkArea {...props} />);
  expect(close()).toHaveAccessibleName(/Fixture Beta/);
  expect(close().getAttribute("aria-label")).not.toBe(firstClose);
  route.destination = "claims";
  rerender(<ShellWorkArea {...props} />);
  const claims = close().getAttribute("aria-label");
  expect(claims).not.toBe(neutralClose);
  route.destination = "partners";
  rerender(<ShellWorkArea {...props} />);
  expect(close().getAttribute("aria-label")).not.toBe(claims);
});
