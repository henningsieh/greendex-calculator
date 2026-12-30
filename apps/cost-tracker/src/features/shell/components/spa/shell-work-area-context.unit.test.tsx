import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, screen } from "@testing-library/react";
import { Button } from "@ui-sdk/react/button";
import { throttle, useQueryState } from "nuqs";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { use, type ComponentProps } from "react";
import { afterEach, expect, it, vi } from "vitest";

import { renderWithMessages } from "@/__tests__/render-with-messages";
import { useOrganizationPanel } from "@/features/organizations/components/spa/organization-panel-context";
import {
  NewProjectButton,
  ProjectCreation,
} from "@/features/projects/components/spa/project-creation";
import {
  readBrowserPreference,
  writePreference,
} from "@/lib/ui-preferences/browser";
import { shellPanelPreference } from "@/lib/ui-preferences/definitions";

const route = vi.hoisted(() => ({
  destination: "projects",
  id: undefined as string | undefined,
  project: undefined as { id: string; name: string } | undefined,
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
  useSelectedLayoutSegment: () => route.destination,
  useParams: () => ({ id: route.id }),
}));
vi.mock("@/features/participations/components/spa/workspace-data", () => ({
  useProject: () => ({ data: route.project }),
}));

import { ShellWorkArea } from "./shell-work-area";

function TestWorkArea(props: ComponentProps<typeof ShellWorkArea>) {
  return (
    <NuqsTestingAdapter>
      <ShellWorkArea {...props} />
    </NuqsTestingAdapter>
  );
}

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
      <TestWorkArea
        workspaceTitle="fixture"
        context={null}
        panel={null}
        availability={{
          projects: true,
          "claim-reviews": true,
          partners: true,
          organization: true,
        }}
        panelStates={{
          projects: closed,
          "claim-reviews": closed,
          partners: closed,
          organization: closed,
        }}
      >
        <OrganizationOpener />
      </TestWorkArea>,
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
      "claim-reviews": true,
      partners: true,
      organization: true,
    },
    panelStates: {
      projects: { open: true, width: 420, expanded: false },
      "claim-reviews": { open: true, width: 420, expanded: false },
      partners: { open: true, width: 420, expanded: false },
      organization: { open: false, width: 420, expanded: false },
    },
    context: null,
    panel: null,
    children: null,
  };
  const { rerender } = renderWithMessages(<TestWorkArea {...props} />);
  const panel = () => screen.getByRole("complementary");
  const close = () => screen.getByTestId("shell-panel-close");
  const neutral = panel().getAttribute("aria-label");
  const neutralClose = close().getAttribute("aria-label");
  route.id = "one";
  route.project = { id: "one", name: "Fixture Alpha" };
  rerender(<TestWorkArea {...props} />);
  expect(panel()).toHaveAccessibleName(/Fixture Alpha/);
  expect(close()).toHaveAccessibleName(/Fixture Alpha/);
  const firstClose = close().getAttribute("aria-label");
  route.id = "two";
  rerender(<TestWorkArea {...props} />);
  expect(panel()).toHaveAccessibleName(neutral ?? "");
  expect(close()).toHaveAccessibleName(neutralClose ?? "");
  route.project = { id: "two", name: "Fixture Beta" };
  rerender(<TestWorkArea {...props} />);
  expect(close()).toHaveAccessibleName(/Fixture Beta/);
  expect(close().getAttribute("aria-label")).not.toBe(firstClose);
  route.destination = "claim-reviews";
  rerender(<TestWorkArea {...props} />);
  const claims = close().getAttribute("aria-label");
  expect(claims).not.toBe(neutralClose);
  route.destination = "partners";
  rerender(<TestWorkArea {...props} />);
  expect(close().getAttribute("aria-label")).not.toBe(claims);
});

it("stacks the workspace column on small screens for queued destination contexts", () => {
  const previous = route.destination;
  const closed = { open: false, expanded: false, width: 420 };
  try {
    for (const destination of [
      "projects",
      "claim-reviews",
      "partners",
    ] as const) {
      route.destination = destination;
      const { unmount } = renderWithMessages(
        <TestWorkArea
          workspaceTitle="fixture"
          context={null}
          panel={null}
          availability={{
            projects: true,
            "claim-reviews": true,
            partners: true,
            organization: true,
          }}
          panelStates={{
            projects: closed,
            "claim-reviews": closed,
            partners: closed,
            organization: closed,
          }}
        >
          {null}
        </TestWorkArea>,
      );
      const root = document.querySelector('[data-shell="workspace"]');
      if (destination === "projects")
        expect(root).not.toHaveClass("max-md:flex-col");
      else expect(root).toHaveClass("max-md:flex-col");
      unmount();
    }
  } finally {
    route.destination = previous;
  }
});

const projectPreference = shellPanelPreference("projects");
const closedProjectPanel = { open: false, expanded: false, width: 540 };

afterEach(() => {
  document.cookie = `${projectPreference.name}=; Path=/; Max-Age=0`;
  window.history.replaceState(null, "", "/");
});

function CancelProjectCreation() {
  const creation = use(ProjectCreation);
  if (!creation?.active) return null;
  return (
    <Button
      type="button"
      data-testid="cancel-creation"
      onClick={creation.close}
    />
  );
}

function ScopeControl() {
  const [scope, setScope] = useQueryState("scope", {
    history: "push",
    limitUrlUpdates: throttle(50),
  });
  return (
    <Button
      type="button"
      data-testid="change-scope"
      onClick={() => void setScope(scope === "hosted" ? "partner" : "hosted")}
    />
  );
}

function renderProjectRegister() {
  route.destination = "projects";
  route.id = undefined;
  writePreference(projectPreference, closedProjectPanel);
  window.history.replaceState(null, "", "/en-GB/app/projects?scope=hosted");
  const client = new QueryClient();
  const contents = (emptyKey: number) => (
    <NuqsTestingAdapter
      searchParams="scope=hosted"
      hasMemory
      rateLimitFactor={1}
      onUrlUpdate={({ queryString, options }) => {
        const url = window.location.pathname + queryString;
        if (options.history === "push") window.history.pushState(null, "", url);
        else window.history.replaceState(null, "", url);
      }}
    >
      <QueryClientProvider client={client}>
        <ShellWorkArea
          workspaceTitle="fixture"
          canCreateProject
          activeOrganizationId="fixture-organization"
          availability={{
            projects: true,
            "claim-reviews": false,
            partners: false,
            organization: false,
          }}
          panelStates={{
            projects: closedProjectPanel,
            "claim-reviews": closedProjectPanel,
            partners: closedProjectPanel,
            organization: closedProjectPanel,
          }}
          context={null}
          panel={<CancelProjectCreation />}
        >
          <ScopeControl />
          <NewProjectButton source="header" />
          <NewProjectButton source="empty" key={emptyKey} />
        </ShellWorkArea>
      </QueryClientProvider>
    </NuqsTestingAdapter>
  );
  const { rerender } = renderWithMessages(contents(0));
  return (key = 0) => rerender(contents(key));
}

it("keeps creation pane resize and expansion temporary when cancelled", async () => {
  const rerender = renderProjectRegister();
  const opener = screen.getByTestId("spa-new-project");
  fireEvent.click(opener);
  await vi.waitFor(() => expect(window.location.search).toContain("panel=new"));
  rerender();

  const panel = screen.getByRole("complementary");
  expect(panel).toHaveFocus();
  const separator = screen.getByRole("separator");
  fireEvent.keyDown(separator, { key: "ArrowLeft" });
  expect(separator).toHaveAttribute("aria-valuenow", "560");
  const expand = screen.getByTestId("shell-panel-expand");
  fireEvent.click(expand);
  expect(expand).toHaveAttribute("aria-expanded", "true");
  fireEvent.click(screen.getByTestId("cancel-creation"));
  await vi.waitFor(() => expect(window.location.search).toBe("?scope=hosted"));
  rerender();

  expect(opener.closest("[data-shell]")).toHaveAttribute("data-panel", "closed");
  expect(opener.closest("[data-shell]")).toHaveAttribute(
    "data-panel-expanded",
    "false",
  );
  expect(screen.getByRole("separator")).toHaveAttribute("aria-valuenow", "540");
  expect(readBrowserPreference(projectPreference)).toEqual(closedProjectPanel);
  expect(opener).toHaveFocus();
});

it("restores focus to the Empty state opener when the register remounts it", async () => {
  const rerender = renderProjectRegister();
  const opener = screen.getByTestId("spa-new-project-empty");
  fireEvent.click(opener);
  await vi.waitFor(() => expect(window.location.search).toContain("panel=new"));
  rerender(1);
  expect(opener).not.toBeInTheDocument();

  fireEvent.click(screen.getByTestId("shell-panel-close"));
  await vi.waitFor(() => expect(window.location.search).toBe("?scope=hosted"));
  rerender(1);
  expect(screen.getByTestId("spa-new-project-empty")).toHaveFocus();
});

it("keeps queued register URL changes when opening or closing creation", async () => {
  const rerender = renderProjectRegister();
  const switchScope = screen.getByTestId("change-scope");
  fireEvent.click(switchScope);
  fireEvent.click(screen.getByTestId("spa-new-project"));
  await vi.waitFor(() =>
    expect(window.location.search).toBe("?scope=partner&panel=new"),
  );
  rerender();

  fireEvent.click(switchScope);
  fireEvent.click(screen.getByTestId("cancel-creation"));
  await vi.waitFor(() => expect(window.location.search).toBe("?scope=hosted"));
});
