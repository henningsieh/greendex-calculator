import { screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { renderWithMessages as render } from "@/__tests__/render-with-messages";

vi.mock("@/features/organizations/components/spa/organization-switcher", () => ({
  OrganizationSwitcher: () => <div data-testid="spa-organization-switcher" />,
}));

import { OrganizationRestricted } from "@/features/organizations/components/spa/organization-restricted";

const organizations = [
  { id: "org-a", name: "Alpha", role: "coordinator" },
  { id: "org-b", name: "Beta", role: "owner" },
];

it("explains who can manage the Organization and keeps switching available", () => {
  render(
    <OrganizationRestricted
      activeOrganizationId="org-a"
      organizations={organizations}
      showSwitcher
    />,
  );

  expect(screen.getByTestId("spa-organization-restricted")).toBeVisible();
  expect(screen.getByRole("heading", { level: 1 })).toBeVisible();
  expect(screen.getByRole("heading", { level: 2 })).toBeVisible();
  expect(screen.getByTestId("spa-organization-switcher")).toBeVisible();
  expect(
    screen.queryByTestId("spa-organization-settings"),
  ).not.toBeInTheDocument();
});

it("omits the switcher when the caller holds no staff role", () => {
  render(
    <OrganizationRestricted
      activeOrganizationId="org-a"
      organizations={[{ id: "org-a", name: "Alpha", role: "participant" }]}
      showSwitcher={false}
    />,
  );

  expect(screen.getByTestId("spa-organization-restricted")).toBeVisible();
  expect(
    screen.queryByTestId("spa-organization-switcher"),
  ).not.toBeInTheDocument();
});
