import { fireEvent, screen } from "@testing-library/react";
import { Button } from "@ui-sdk/react/button";
import { expect, it, vi } from "vitest";

import { renderWithMessages } from "@/__tests__/render-with-messages";
import { useOrganizationPanel } from "@/features/organizations/components/spa/organization-panel-context";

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

function OrganizationOpener() {
  const panel = useOrganizationPanel();
  return (
    <Button
      type="button"
      data-testid="edit"
      onClick={(event) =>
        panel?.open(
          { kind: "settings", organizationId: "org" },
          event.currentTarget,
        )
      }
    />
  );
}

it("keeps explicit Organization actions open without preference storage", () => {
  const previous = route.destination;
  route.destination = "organization";
  const cookie = vi.spyOn(document, "cookie", "set").mockImplementation(() => {
    throw new Error("storage unavailable");
  });
  try {
    const closed = { open: false, expanded: false, width: 420 };
    renderWithMessages(
      <ShellWorkArea
        workspaceTitle="fixture"
        context={null}
        panel={null}
        availability={{
          projects: true,
          claims: true,
          partners: true,
          organization: true,
        }}
        panelStates={{
          projects: closed,
          claims: closed,
          partners: closed,
          organization: closed,
        }}
      >
        <OrganizationOpener />
      </ShellWorkArea>,
    );
    const opener = screen.getByTestId("edit");
    const root = opener.closest("[data-shell]");
    expect(root).toHaveAttribute("data-panel", "closed");
    fireEvent.click(opener);
    expect(cookie).toHaveBeenCalled();
    expect(root).toHaveAttribute("data-panel", "open");
    fireEvent.click(screen.getByTestId("shell-panel-close"));
    expect(root).toHaveAttribute("data-panel", "closed");
  } finally {
    cookie.mockRestore();
    route.destination = previous;
  }
});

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
