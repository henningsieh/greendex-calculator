import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";

import { renderWithMessages as render } from "@/__tests__/render-with-messages";

const mocks = vi.hoisted(() => ({
  setActive: vi.fn(),
  reload: vi.fn(),
}));

vi.mock("@/lib/auth-client", () => ({
  authClient: { organization: { setActive: mocks.setActive } },
}));
vi.mock(
  "@/features/organizations/organization-switch",
  async (importOriginal) => ({
    ...(await importOriginal<
      typeof import("@/features/organizations/organization-switch")
    >()),
    reloadOrganizationPage: mocks.reload,
  }),
);

import { OrganizationSwitcher } from "@/features/organizations/components/spa/organization-switcher";

const organizations = [
  { id: "org-a", name: "Alpha", role: "owner" },
  { id: "org-b", name: "Beta", role: "admin" },
];

beforeAll(() => {
  HTMLElement.prototype.showPopover = function () {
    this.style.display = "block";
  };
  HTMLElement.prototype.hidePopover = function () {
    this.style.display = "none";
  };
  Element.prototype.getAnimations = () => [];
  Element.prototype.scrollIntoView = () => {};
  Element.prototype.getClientRects = () => {
    const rects = [new DOMRect(0, 0, 100, 30)];
    return Object.assign(rects, {
      item: (index: number) => rects[index] ?? null,
    });
  };
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.setActive.mockResolvedValue({});
});

function renderSwitcher() {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <OrganizationSwitcher
        activeOrganizationId="org-a"
        organizations={organizations}
      />
    </QueryClientProvider>,
  );
}

it("marks the current membership and reloads after switching", async () => {
  const user = userEvent.setup();
  renderSwitcher();
  await user.click(screen.getByTestId("spa-organization-switcher"));

  expect(
    await screen.findByTestId("spa-switch-organization-org-a"),
  ).toHaveAttribute("aria-checked", "true");
  await user.click(screen.getByTestId("spa-switch-organization-org-b"));

  await waitFor(() => {
    expect(mocks.setActive).toHaveBeenCalledExactlyOnceWith({
      organizationId: "org-b",
    });
    expect(mocks.reload).toHaveBeenCalledOnce();
  });
});

it("shows safe feedback and does not reload when switching fails", async () => {
  mocks.setActive.mockRejectedValue(new Error("revoked"));
  const user = userEvent.setup();
  renderSwitcher();
  await user.click(screen.getByTestId("spa-organization-switcher"));
  await user.click(await screen.findByTestId("spa-switch-organization-org-b"));

  await waitFor(() => {
    expect(screen.getByRole("alert")).toHaveAttribute(
      "data-switch-status",
      "failed",
    );
  });
  expect(mocks.reload).not.toHaveBeenCalled();
});
