import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, expect, it, vi } from "vitest";

import { renderWithMessages } from "@/__tests__/render-with-messages";
import {
  SpaNotifications,
  useNotifications,
} from "@/features/shell/components/notifications";

import { GroupOrganizerInvitations } from "./group-organizer-invitations";

const issue = vi.hoisted(() => vi.fn());
vi.mock("@/lib/orpc/orpc", () => ({
  orpc: { groupOrganizerInvitations: { issue } },
  orpcQuery: {
    groupOrganizerInvitations: {
      list: {
        queryOptions: () => ({
          queryKey: ["invitations"],
          queryFn: async () => [],
        }),
      },
    },
  },
}));

function renderInvitations() {
  const queryClient = new QueryClient();
  renderWithMessages(
    <QueryClientProvider client={queryClient}>
      <SpaNotifications>
        <InvitationsWithNotifications />
      </SpaNotifications>
    </QueryClientProvider>,
  );
}

function InvitationsWithNotifications() {
  const { show } = useNotifications();
  return (
    <GroupOrganizerInvitations
      partnershipId="partnership"
      editable
      notify={show}
    />
  );
}

beforeAll(() => {
  Element.prototype.getAnimations = () => [];
});

afterEach(() => {
  cleanup();
  issue.mockReset();
});

it.each([
  ["sent", "success"],
  ["failed", "error"],
] as const)(
  "shows the SPA notification for fulfilled delivery %s",
  async (delivery, type) => {
    issue.mockResolvedValue({ delivery });
    renderInvitations();
    const user = userEvent.setup();
    await user.type(
      screen.getByTestId("group-organizer-invite-email"),
      "recipient@example.invalid",
    );
    await user.click(screen.getByTestId("issue-group-organizer-invitation"));
    expect(await screen.findByTestId("spa-notification")).toHaveAttribute(
      "data-notification-type",
      type,
    );
  },
);

const submittedEmail = "recipient@example.invalid";

it.each([
  [submittedEmail, "sent", ""],
  ["next@example.invalid", "sent", "next@example.invalid"],
  [submittedEmail, "rejected", submittedEmail],
] as const)(
  "keeps the correct draft %s after the request is %s",
  async (draft, outcome, expected) => {
    const request = Promise.withResolvers<{ delivery: "sent" }>();
    issue.mockReturnValue(request.promise);
    renderInvitations();

    const user = userEvent.setup();
    const email = screen.getByTestId("group-organizer-invite-email");
    const submit = screen.getByTestId("issue-group-organizer-invitation");
    await user.type(email, submittedEmail);
    await user.click(submit);
    expect(issue).toHaveBeenCalledWith(
      expect.objectContaining({ email: submittedEmail }),
    );
    expect(submit).toBeDisabled();

    if (draft !== submittedEmail) {
      await user.clear(email);
      await user.type(email, draft);
    }
    if (outcome === "sent") request.resolve({ delivery: "sent" });
    else request.reject(new Error("request rejected"));

    await waitFor(() => expect(submit).toBeEnabled());
    expect(email).toHaveValue(expected);
  },
);
