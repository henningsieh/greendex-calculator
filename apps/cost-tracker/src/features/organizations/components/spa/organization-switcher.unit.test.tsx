import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";

import { renderWithMessages as render } from "@/__tests__/render-with-messages";

const mocks = vi.hoisted(() => ({
  setActive: vi.fn(),
  getSession: vi.fn(),
  reload: vi.fn(),
}));

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    organization: { setActive: mocks.setActive },
    getSession: mocks.getSession,
  },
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
import { isOrganizationSwitchBlocked } from "@/features/organizations/organization-switch";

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
  mocks.getSession.mockResolvedValue({
    data: { session: { activeOrganizationId: "org-a" } },
  });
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
  return client;
}

async function selectOtherOrganization() {
  const user = userEvent.setup();
  await user.click(screen.getByTestId("spa-organization-switcher"));
  await user.click(await screen.findByTestId("spa-switch-organization-org-b"));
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

it("shows safe feedback without reloading after a rejection leaves the session unchanged", async () => {
  mocks.setActive.mockResolvedValue({ error: { status: 400 } });
  const client = renderSwitcher();
  await selectOtherOrganization();

  expect(await screen.findByRole("alert")).toHaveAttribute(
    "data-switch-status",
    "failed",
  );
  expect(mocks.reload).not.toHaveBeenCalled();
  expect(isOrganizationSwitchBlocked(client)).toBe(false);
});

it("reloads after a lost switch response without unblocking organization writes", async () => {
  const response = Promise.withResolvers<never>();
  mocks.setActive.mockReturnValueOnce(response.promise);
  const client = renderSwitcher();
  mocks.reload.mockImplementationOnce(() => {
    expect(isOrganizationSwitchBlocked(client)).toBe(true);
  });
  await selectOtherOrganization();
  expect(isOrganizationSwitchBlocked(client)).toBe(true);

  response.reject(new TypeError("Network error"));

  await waitFor(() => expect(mocks.reload).toHaveBeenCalledOnce());
  expect(isOrganizationSwitchBlocked(client)).toBe(true);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("keeps writes blocked while checking whether a rejected switch cleared the active organization", async () => {
  const session = Promise.withResolvers<{
    data: { session: { activeOrganizationId: null } };
  }>();
  mocks.setActive.mockResolvedValue({ error: { status: 403 } });
  mocks.getSession.mockReturnValueOnce(session.promise);
  const client = renderSwitcher();
  await selectOtherOrganization();

  expect(mocks.getSession).toHaveBeenCalledExactlyOnceWith({
    query: { disableCookieCache: true },
    fetchOptions: { cache: "no-store" },
  });
  expect(isOrganizationSwitchBlocked(client)).toBe(true);
  expect(screen.getByTestId("spa-organization-switcher")).toBeDisabled();
  expect(mocks.reload).not.toHaveBeenCalled();

  session.resolve({ data: { session: { activeOrganizationId: null } } });

  await waitFor(() => expect(mocks.reload).toHaveBeenCalledOnce());
  expect(isOrganizationSwitchBlocked(client)).toBe(true);
});
