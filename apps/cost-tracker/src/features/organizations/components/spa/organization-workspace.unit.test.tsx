import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, expect, it, vi } from "vitest";

import { renderWithMessages as render } from "@/__tests__/render-with-messages";

vi.mock("@/features/organizations/components/spa/organization-overview", () => ({
  OrganizationOverview: ({
    activeOrganizationId,
  }: {
    activeOrganizationId: string;
  }) => (
    <div
      data-testid="spa-organization-settings-content"
      data-organization-id={activeOrganizationId}
    />
  ),
}));
vi.mock("@/features/organizations/components/spa/organization-team", () => ({
  OrganizationTeam: ({
    activeOrganizationId,
  }: {
    activeOrganizationId: string;
  }) => (
    <div
      data-testid="spa-organization-team-content"
      data-organization-id={activeOrganizationId}
    />
  ),
}));
vi.mock("@/features/organizations/components/spa/organization-switcher", () => ({
  OrganizationSwitcher: () => <div data-testid="spa-organization-switcher" />,
}));

import { OrganizationWorkspace } from "@/features/organizations/components/spa/organization-workspace";

beforeAll(() => {
  Element.prototype.getAnimations = () => [];
  Element.prototype.scrollIntoView = () => {};
});

const props = {
  activeOrganizationId: "org-a",
  membershipRole: "owner",
  organizations: [
    { id: "org-a", name: "Alpha", role: "owner" },
    { id: "org-b", name: "Beta", role: "admin" },
  ],
};

it("shows Overview first and switches to Team without changing destinations", async () => {
  const user = userEvent.setup();
  render(<OrganizationWorkspace {...props} />);

  const overviewTab = screen.getByTestId("spa-organization-tab-overview");
  const teamTab = screen.getByTestId("spa-organization-tab-team");
  expect(overviewTab).toHaveAttribute("aria-selected", "true");
  expect(screen.getByTestId("spa-organization-settings-content")).toHaveAttribute(
    "data-organization-id",
    "org-a",
  );
  expect(
    screen.queryByTestId("spa-organization-team-content"),
  ).not.toBeInTheDocument();
  expect(screen.getByTestId("spa-organization-switcher")).toBeVisible();

  await user.click(teamTab);

  expect(teamTab).toHaveAttribute("aria-selected", "true");
  expect(screen.getByTestId("spa-organization-team-content")).toHaveAttribute(
    "data-organization-id",
    "org-a",
  );
  expect(
    screen.queryByTestId("spa-organization-settings-content"),
  ).not.toBeInTheDocument();
});
