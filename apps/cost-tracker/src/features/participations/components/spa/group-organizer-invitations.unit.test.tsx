import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, screen } from "@testing-library/react";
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
    const queryClient = new QueryClient();
    renderWithMessages(
      <QueryClientProvider client={queryClient}>
        <SpaNotifications>
          <InvitationsWithNotifications />
        </SpaNotifications>
      </QueryClientProvider>,
    );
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
