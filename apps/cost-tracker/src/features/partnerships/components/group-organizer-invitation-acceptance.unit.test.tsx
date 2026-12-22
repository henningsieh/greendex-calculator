import { cleanup, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";

import { renderWithMessages } from "@/__tests__/render-with-messages";

import { GroupOrganizerInvitationAcceptance } from "./group-organizer-invitation-acceptance";

const accept = vi.hoisted(() => vi.fn());
vi.mock("@/lib/orpc/orpc", () => ({
  orpc: { groupOrganizerInvitations: { accept } },
}));
vi.mock("@/lib/auth-client", () => ({ authClient: {} }));
vi.mock("@/features/authentication/components/sign-out-button", () => ({
  SignOutButton: () => null,
}));
vi.mock("@/lib/i18n/routing", () => ({ useRouter: () => ({}) }));

const firstSecret = "A".repeat(43);
const secondSecret = "B".repeat(43);
const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

function open(id: string, fragment = "") {
  cleanup();
  history.replaceState(null, "", `/group-organizer-invitations/${id}${fragment}`);
  renderWithMessages(
    <GroupOrganizerInvitationAcceptance
      invitationId={id}
      returnTo={`/group-organizer-invitations/${id}`}
      account={{ email: "recipient@example.invalid", emailVerified: true }}
    />,
  );
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  history.replaceState(null, "", "/");
  vi.restoreAllMocks();
  accept.mockReset();
});

it("recovers two invitation links independently and clears only the accepted one", async () => {
  accept.mockResolvedValue({
    organizationId: "partner",
    partnershipId: "partnership",
  });
  open("first", `#${firstSecret}`);
  expect(location.hash).toBe("");
  open("second", `#${secondSecret}`);
  expect(location.hash).toBe("");
  open("first");
  await userEvent.click(screen.getByTestId("accept-group-organizer-invitation"));
  await screen.findByTestId("group-organizer-invitation-accepted");
  expect(accept).toHaveBeenLastCalledWith({
    invitationId: "first",
    secret: firstSecret,
  });

  open("first");
  expect(
    screen.getByTestId("group-organizer-invitation-missing-link"),
  ).toBeVisible();
  open("second");
  await userEvent.click(screen.getByTestId("accept-group-organizer-invitation"));
  await screen.findByTestId("group-organizer-invitation-accepted");
  expect(accept).toHaveBeenLastCalledWith({
    invitationId: "second",
    secret: secondSecret,
  });
});

it("expires recovery for only the invitation that reached its deadline", () => {
  const now = vi.spyOn(Date, "now").mockReturnValue(0);
  open("first", `#${firstSecret}`);
  now.mockReturnValue(1000);
  open("second", `#${secondSecret}`);
  now.mockReturnValue(sevenDaysMs);
  expect(localStorage.length).toBe(2);
  open("first");
  expect(
    screen.getByTestId("group-organizer-invitation-missing-link"),
  ).toBeVisible();
  expect(localStorage.length).toBe(1);
  open("second");
  expect(screen.getByTestId("accept-group-organizer-invitation")).toBeEnabled();
  now.mockReturnValue(sevenDaysMs + 1000);
  open("second");
  expect(
    screen.getByTestId("group-organizer-invitation-missing-link"),
  ).toBeVisible();
  expect(localStorage.length).toBe(0);
});
