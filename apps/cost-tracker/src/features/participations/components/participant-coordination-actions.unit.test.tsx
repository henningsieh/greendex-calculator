"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { renderWithMessages as render } from "@/__tests__/render-with-messages";
import { ParticipantCoordinationFrame } from "@/features/participations/components/participant-coordination-frame";
import { createQueryClient } from "@/lib/tanstack-react-query/client";

const authState = vi.hoisted(() => ({
  pending: false,
  refetching: false,
  userId: "user-1",
  organizationId: "partner-1",
}));

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    useSession: () => ({
      data: authState.pending
        ? undefined
        : {
            user: { id: authState.userId },
            session: { activeOrganizationId: authState.organizationId },
          },
      isPending: authState.pending,
      isRefetching: authState.refetching,
      error: null,
    }),
    useActiveOrganization: () => ({
      data: authState.pending
        ? undefined
        : {
            id: authState.organizationId,
            members: [{ userId: authState.userId, role: "owner" }],
          },
      isPending: authState.pending,
      isRefetching: authState.refetching,
      error: null,
    }),
  },
}));

const action = {
  userId: "user-1",
  organizationId: "partner-1",
  archived: false,
};

function renderFrame() {
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <ParticipantCoordinationFrame description="" action={action}>
        {null}
      </ParticipantCoordinationFrame>
    </QueryClientProvider>,
  );
}

describe("ParticipantCoordinationFrame header actions", () => {
  it("holds the action space with a skeleton while the organization context is undecided", async () => {
    authState.pending = true;
    authState.refetching = false;
    renderFrame();
    expect(await screen.findAllByTestId("loading-skeleton")).not.toHaveLength(0);
    expect(screen.queryByTestId("add-registered-person")).not.toBeInTheDocument();
    expect(screen.queryByTestId("invite-person-email")).not.toBeInTheDocument();
    authState.pending = false;
  });

  it("renders the actions once the organization context resolves", async () => {
    authState.pending = false;
    authState.refetching = false;
    renderFrame();
    expect(await screen.findByTestId("add-registered-person")).toBeVisible();
    expect(screen.getByTestId("invite-person-email")).toBeVisible();
  });

  it("renders nothing once decided against the viewer (no shift, no skeleton)", async () => {
    authState.pending = false;
    authState.refetching = false;
    authState.organizationId = "other-organization";
    renderFrame();
    await waitFor(() =>
      expect(screen.queryByTestId("protected-page-header")).toBeInTheDocument(),
    );
    expect(screen.queryByTestId("add-registered-person")).not.toBeInTheDocument();
    expect(screen.queryAllByTestId("loading-skeleton")).toHaveLength(0);
    authState.organizationId = "partner-1";
  });

  it("keeps the actions mounted across background refetches", async () => {
    authState.pending = false;
    authState.refetching = false;
    const view = renderFrame();
    expect(await screen.findByTestId("add-registered-person")).toBeVisible();
    authState.refetching = true;
    view.rerender(
      <QueryClientProvider client={createQueryClient()}>
        <ParticipantCoordinationFrame description="" action={action}>
          {null}
        </ParticipantCoordinationFrame>
      </QueryClientProvider>,
    );
    expect(await screen.findByTestId("add-registered-person")).toBeVisible();
    expect(screen.getByTestId("invite-person-email")).toBeVisible();
    expect(screen.queryByTestId("loading-skeleton")).not.toBeInTheDocument();
    authState.refetching = false;
  });
});
