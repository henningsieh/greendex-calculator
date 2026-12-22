import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { screen } from "@testing-library/react";
import { createAgent } from "@ui-sdk/react/agent";
import { expect, it, vi } from "vitest";

import { renderWithMessages } from "@/__tests__/render-with-messages";

const data = vi.hoisted(() => ({
  id: "org-a",
  name: "Fixture name",
  country: "DE",
}));
vi.mock("@/lib/orpc/orpc", () => ({
  orpcQuery: {
    organizations: {
      getSettings: {
        queryOptions: () => ({
          queryKey: ["settings"],
          queryFn: () => data,
          initialData: data,
        }),
      },
    },
  },
}));

import { OrganizationOverview } from "./organization-overview";
import { OrganizationPanelProvider } from "./organization-panel-context";

function renderOverview(id: string) {
  return renderWithMessages(
    <QueryClientProvider client={new QueryClient()}>
      <OrganizationPanelProvider>
        <div data-shell="workspace" data-panel="closed">
          <main data-shell-region="work">
            <OrganizationOverview activeOrganizationId={id} />
          </main>
          <aside data-shell-panel="workspace" tabIndex={-1} />
        </div>
      </OrganizationPanelProvider>
    </QueryClientProvider>,
  );
}

it("does not reveal facts belonging to another Organization", () => {
  renderOverview("org-b");
  expect(
    screen.queryByTestId("spa-organization-saved-name"),
  ).not.toBeInTheDocument();
  expect(screen.queryByTestId("spa-edit-organization")).not.toBeInTheDocument();
  expect(screen.getByRole("alert")).toBeVisible();
});

it("exposes a named edit opener to an agent", async () => {
  const agent = createAgent();
  renderOverview("org-a");
  const opener = screen.getByTestId("spa-edit-organization");
  const entry = agent
    .snapshot()
    .find((item) => item.component === "button" && !item.offPage);
  expect(entry?.ref).toBeTruthy();
  const result = await agent.act({
    steps: [{ ref: entry!.ref, action: "press" }],
  });
  expect(result.ok).toBe(true);
  expect(opener.closest("[data-shell]")).toHaveAttribute("data-panel", "open");
});
