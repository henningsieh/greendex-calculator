import { ORGANIZATION_ROLES } from "@greendex/auth/permissions";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithMessages as render } from "@/__tests__/render-with-messages";

const mocks = vi.hoisted(() => ({
  toastAdd: vi.fn(),
  inviteMember: vi.fn(),
  cancelInvitation: vi.fn(),
  invitationSent: false,
  memberOrganizationId: "org-1" as string | undefined,
  member2OrganizationId: undefined as string | undefined,
  invitationOrganizationId: "org-1" as string | undefined,
  invitation2OrganizationId: undefined as string | undefined,
}));
vi.mock("@/components/ui/toast", () => ({
  toast: { add: mocks.toastAdd },
}));

vi.mock("@/lib/orpc/orpc", () => ({
  orpc: {
    organizations: {
      cancelInvitation: mocks.cancelInvitation,
    },
  },
  orpcQuery: {
    organizations: {
      inviteMember: {
        mutationOptions: (options: object) => ({
          mutationFn: (input: unknown) => mocks.inviteMember(input),
          ...options,
        }),
      },
      listMembers: {
        queryOptions: () => ({
          queryKey: ["organizations", "listMembers"],
          queryFn: async () => {
            const member2OrganizationId =
              mocks.member2OrganizationId ?? mocks.memberOrganizationId;
            return {
              members: [
                {
                  ...(mocks.memberOrganizationId === undefined
                    ? {}
                    : { organizationId: mocks.memberOrganizationId }),
                  id: "member-1",
                  userId: "owner-1",
                  name: "Staff Owner",
                  email: "owner@example.org",
                  role: ORGANIZATION_ROLES.OrganizationOwner,
                  createdAt: new Date("2026-01-01T00:00:00.000Z").toISOString(),
                },
                {
                  ...(member2OrganizationId === undefined
                    ? {}
                    : { organizationId: member2OrganizationId }),
                  id: "member-2",
                  userId: "hybrid-1",
                  name: "Hybrid Admin",
                  email: "hybrid@example.org",
                  role: `${ORGANIZATION_ROLES.OrganizationAdmin},${ORGANIZATION_ROLES.Participant}`,
                  createdAt: new Date("2026-01-02T00:00:00.000Z").toISOString(),
                },
              ],
            };
          },
        }),
        queryKey: () => ["organizations", "listMembers"],
      },
      listPendingInvitations: {
        queryOptions: () => ({
          queryKey: ["organizations", "listPendingInvitations"],
          queryFn: async () => {
            const invitation2OrganizationId =
              mocks.invitation2OrganizationId ?? mocks.invitationOrganizationId;
            return {
              invitations: [
                {
                  ...(mocks.invitationOrganizationId === undefined
                    ? {}
                    : { organizationId: mocks.invitationOrganizationId }),
                  id: "invitation-1",
                  email: "pending@example.org",
                  role: ORGANIZATION_ROLES.OrganizationAdmin,
                  expiresAt: new Date("2026-02-01T00:00:00.000Z").toISOString(),
                  createdAt: new Date("2026-01-03T00:00:00.000Z").toISOString(),
                },
                {
                  ...(invitation2OrganizationId === undefined
                    ? {}
                    : { organizationId: invitation2OrganizationId }),
                  id: "invitation-2",
                  email: "second@example.org",
                  role: ORGANIZATION_ROLES.OrganizationAdmin,
                  expiresAt: new Date("2026-02-01T00:00:00.000Z").toISOString(),
                  createdAt: new Date("2026-01-03T00:00:00.000Z").toISOString(),
                },
                ...(mocks.invitationSent
                  ? [
                      {
                        ...(mocks.invitationOrganizationId === undefined
                          ? {}
                          : { organizationId: mocks.invitationOrganizationId }),
                        id: "invitation-3",
                        email: "new@example.org",
                        role: ORGANIZATION_ROLES.OrganizationAdmin,
                        expiresAt: "2026-02-01T00:00:00.000Z",
                        createdAt: "2026-01-03T00:00:00.000Z",
                      },
                    ]
                  : []),
              ],
            };
          },
        }),
        queryKey: () => ["organizations", "listPendingInvitations"],
      },
    },
  },
}));

import { OrganizationTeam } from "@/features/organizations/components/organization-team";
import { StaffInviteAction } from "@/features/organizations/components/staff-invite-action";

function renderTeam(
  membershipRole: string = ORGANIZATION_ROLES.OrganizationOwner,
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <StaffInviteAction
        activeOrganizationId="org-1"
        membershipRole={membershipRole}
      />
      <OrganizationTeam activeOrganizationId="org-1" />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.invitationSent = false;
  mocks.memberOrganizationId = "org-1";
  mocks.member2OrganizationId = undefined;
  mocks.invitationOrganizationId = "org-1";
  mocks.invitation2OrganizationId = undefined;
  mocks.inviteMember.mockImplementation(async () => {
    mocks.invitationSent = true;
    return {
      invitationId: "invitation-3",
      email: "new@example.org",
      role: ORGANIZATION_ROLES.OrganizationAdmin,
      organizationId: "org-1",
    };
  });
  mocks.cancelInvitation.mockResolvedValue({ success: true });
});

describe("Organization team", () => {
  it("lists members with combined roles and pending invitations", async () => {
    renderTeam();

    expect(await screen.findByTestId("staff-member-member-1")).toBeTruthy();
    expect(screen.getByTestId("staff-member-member-2")).toBeTruthy();
    expect(
      screen.queryByTestId("staff-invitation-invitation-1"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("staff-invitation-count")).toHaveAttribute(
      "data-count",
      "2",
    );
    expect(
      within(screen.getByTestId("staff-member-member-2")).getByTestId(
        "staff-role-participant",
      ),
    ).toHaveAttribute("data-role", "participant");
    await userEvent.click(screen.getByTestId("staff-tab-invitations"));
    expect(screen.getByTestId("staff-invitation-invitation-1")).toBeVisible();
  });

  it("sends an invitation and refreshes the count and rows without leaving the tab", async () => {
    const user = userEvent.setup();
    renderTeam();
    await screen.findByTestId("staff-member-member-1");

    const trigger = screen.getByTestId("open-staff-invitation");
    const invitations = screen.getByTestId("staff-tab-invitations");
    await user.click(invitations);
    expect(screen.getByTestId("open-staff-invitation")).toBe(trigger);
    await user.click(trigger);
    await user.type(screen.getByTestId("staff-invite-email"), "new@example.org");
    await user.click(screen.getByTestId("send-staff-invitation"));

    await waitFor(() =>
      expect(screen.queryByTestId("staff-invite")).not.toBeInTheDocument(),
    );
    expect(trigger).toHaveFocus();
    expect(invitations).toHaveAttribute("aria-selected", "true");
    expect(
      await screen.findByTestId("staff-invitation-invitation-3"),
    ).toBeVisible();
    expect(screen.getByTestId("staff-invitation-count")).toHaveAttribute(
      "data-count",
      "3",
    );
    await waitFor(() =>
      expect(mocks.inviteMember).toHaveBeenCalledWith({
        organizationId: "org-1",
        email: "new@example.org",
        role: ORGANIZATION_ROLES.OrganizationAdmin,
      }),
    );
    await waitFor(() =>
      expect(mocks.toastAdd).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ type: "success" }),
      ),
    );
  });

  it.each([
    ["owner", true],
    ["admin", false],
    ["admin,participant", false],
  ] as const)("limits the grant choices for %s", async (role, mayGrantOwner) => {
    const user = userEvent.setup();
    renderTeam(role);
    await user.click(await screen.findByTestId("open-staff-invitation"));
    await user.click(screen.getByTestId("staff-invite-role"));
    expect(await screen.findByTestId("staff-invite-role-admin")).toBeVisible();
    if (mayGrantOwner)
      expect(screen.getByTestId("staff-invite-role-owner")).toBeVisible();
    else
      expect(
        screen.queryByTestId("staff-invite-role-owner"),
      ).not.toBeInTheDocument();
  });

  it("resets the email and grant role after a successful invitation", async () => {
    const user = userEvent.setup();
    renderTeam();
    const trigger = await screen.findByTestId("open-staff-invitation");
    await user.click(trigger);
    await user.type(screen.getByTestId("staff-invite-email"), "new@example.org");
    await user.click(screen.getByTestId("staff-invite-role"));
    await user.click(await screen.findByTestId("staff-invite-role-owner"));
    await user.click(screen.getByTestId("send-staff-invitation"));
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(mocks.inviteMember).toHaveBeenNthCalledWith(1, {
      organizationId: "org-1",
      email: "new@example.org",
      role: ORGANIZATION_ROLES.OrganizationOwner,
    });

    await user.click(trigger);
    expect(screen.getByTestId("staff-invite-email")).toHaveValue("");
    await user.type(
      screen.getByTestId("staff-invite-email"),
      "another@example.org",
    );
    await user.click(screen.getByTestId("send-staff-invitation"));
    await waitFor(() =>
      expect(mocks.inviteMember).toHaveBeenNthCalledWith(2, {
        organizationId: "org-1",
        email: "another@example.org",
        role: ORGANIZATION_ROLES.OrganizationAdmin,
      }),
    );
  });

  it.each(["participant", "project-coordinator"])(
    "does not infer invitation authority for %s from the roster",
    async (role) => {
      renderTeam(role);
      expect(await screen.findByTestId("staff-member-member-1")).toBeVisible();
      expect(
        screen.queryByTestId("open-staff-invitation"),
      ).not.toBeInTheDocument();
    },
  );

  it("keeps invitation failures inline without a success toast", async () => {
    mocks.inviteMember.mockRejectedValueOnce(new Error("network unavailable"));
    const user = userEvent.setup();
    renderTeam();
    await screen.findByTestId("staff-member-member-1");

    await user.click(screen.getByTestId("open-staff-invitation"));
    await user.type(screen.getByTestId("staff-invite-email"), "new@example.org");
    await user.click(screen.getByTestId("send-staff-invitation"));

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByTestId("staff-invite")).toBeVisible();
    expect(screen.getByTestId("staff-invite-email")).toHaveValue(
      "new@example.org",
    );
    expect(mocks.toastAdd).not.toHaveBeenCalled();
  });

  it("refreshes invitations even when the Team body has not hydrated yet", async () => {
    const user = userEvent.setup();
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const view = render(
      <QueryClientProvider client={client}>
        <StaffInviteAction activeOrganizationId="org-1" membershipRole="admin" />
      </QueryClientProvider>,
    );
    const trigger = screen.getByTestId("open-staff-invitation");
    await user.click(trigger);
    await user.type(screen.getByTestId("staff-invite-email"), "new@example.org");
    await user.click(screen.getByTestId("send-staff-invitation"));
    await waitFor(() => {
      expect(
        client.getQueryData(["organizations", "listPendingInvitations"]),
      ).toEqual({
        invitations: expect.arrayContaining([
          expect.objectContaining({ id: "invitation-3" }),
        ]),
      });
    });
    expect(trigger).toHaveFocus();
    view.unmount();
  });

  it("cancels a pending invitation", async () => {
    const user = userEvent.setup();
    renderTeam();
    await user.click(await screen.findByTestId("staff-tab-invitations"));
    await screen.findByTestId("staff-invitation-invitation-1");

    await user.click(screen.getByTestId("cancel-staff-invitation-invitation-1"));
    await user.click(
      within(await screen.findByRole("dialog")).getByTestId(
        "confirm-dialog-execute",
      ),
    );

    await waitFor(() =>
      expect(mocks.cancelInvitation).toHaveBeenCalledWith({
        organizationId: "org-1",
        invitationId: "invitation-1",
      }),
    );
    await waitFor(() =>
      expect(mocks.toastAdd).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ type: "success" }),
      ),
    );
  });
  it.each(["success", "failure"])(
    "keeps each revocation pending when the second request settles with %s",
    async (outcome) => {
      const first = Promise.withResolvers<{ success: boolean }>();
      const second = Promise.withResolvers<{ success: boolean }>();
      mocks.cancelInvitation
        .mockReturnValueOnce(first.promise)
        .mockReturnValueOnce(second.promise);
      const user = userEvent.setup();
      renderTeam();
      await user.click(await screen.findByTestId("staff-tab-invitations"));
      const firstTrigger = await screen.findByTestId(
        "cancel-staff-invitation-invitation-1",
      );
      const secondTrigger = screen.getByTestId(
        "cancel-staff-invitation-invitation-2",
      );

      await user.click(firstTrigger);
      await user.click(
        within(await screen.findByRole("dialog")).getByTestId(
          "confirm-dialog-execute",
        ),
      );
      expect(firstTrigger).toBeDisabled();
      expect(secondTrigger).toBeEnabled();
      await user.click(secondTrigger);
      await user.click(
        within(await screen.findByRole("dialog")).getByTestId(
          "confirm-dialog-execute",
        ),
      );
      expect(firstTrigger).toBeDisabled();
      expect(secondTrigger).toBeDisabled();

      await act(async () => {
        if (outcome === "success") second.resolve({ success: true });
        else second.reject(new Error("network unavailable"));
      });
      await waitFor(() => expect(secondTrigger).toBeEnabled());
      expect(firstTrigger).toBeDisabled();

      await act(async () => first.resolve({ success: true }));
      await waitFor(() => expect(firstTrigger).toBeEnabled());
    },
  );

  it("leaves a dismissed invitation active and disables cancellation while executing", async () => {
    mocks.cancelInvitation.mockImplementation(() => new Promise(() => {}));
    const user = userEvent.setup();
    renderTeam();
    await user.click(await screen.findByTestId("staff-tab-invitations"));
    const trigger = await screen.findByTestId(
      "cancel-staff-invitation-invitation-1",
    );
    await user.click(trigger);
    await user.click(
      within(await screen.findByRole("dialog")).getByTestId(
        "confirm-dialog-close",
      ),
    );
    expect(mocks.cancelInvitation).not.toHaveBeenCalled();
    expect(trigger).toBeEnabled();
    await user.click(trigger);
    await user.click(
      within(await screen.findByRole("dialog")).getByTestId(
        "confirm-dialog-execute",
      ),
    );
    expect(mocks.cancelInvitation).toHaveBeenCalledExactlyOnceWith({
      organizationId: "org-1",
      invitationId: "invitation-1",
    });
    expect(trigger).toBeDisabled();
  });

  it("hides fetched invitations from another Organization", async () => {
    mocks.invitationOrganizationId = "org-2";
    const user = userEvent.setup();
    renderTeam();
    expect(
      await screen.findByTestId("organization-team-mismatch"),
    ).toHaveAttribute("role", "alert");
    expect(screen.getByTestId("member-name-member-1")).toBeTruthy();
    expect(screen.getByTestId("staff-invitation-count")).toHaveAttribute(
      "data-count",
      "0",
    );
    await user.click(await screen.findByTestId("staff-tab-invitations"));
    const row = await screen.findByTestId("staff-invitation-unverified-0");
    expect(row).toBeVisible();
    expect(
      screen.queryByTestId("invitation-email-invitation-1"),
    ).not.toBeInTheDocument();
    expect(within(row).queryByTestId("staff-role-admin")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("cancel-staff-invitation-invitation-1"),
    ).not.toBeInTheDocument();
    expect(mocks.cancelInvitation).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("hides rows without an Organization id from an older server", async () => {
    mocks.memberOrganizationId = undefined;
    mocks.invitationOrganizationId = undefined;
    const user = userEvent.setup();
    renderTeam();
    expect(
      await screen.findByTestId("organization-team-mismatch"),
    ).toHaveAttribute("role", "alert");
    expect(screen.getByTestId("staff-invitation-count")).toHaveAttribute(
      "data-count",
      "0",
    );
    expect(screen.queryByTestId("member-name-member-1")).not.toBeInTheDocument();
    expect(screen.queryByTestId("member-email-member-1")).not.toBeInTheDocument();
    expect(screen.queryByTestId("staff-role-owner")).not.toBeInTheDocument();
    expect(screen.getByTestId("staff-member-unverified-0")).toBeVisible();
    await user.click(await screen.findByTestId("staff-tab-invitations"));
    expect(screen.getByTestId("staff-invitation-unverified-0")).toBeVisible();
    expect(
      screen.queryByTestId("invitation-email-invitation-1"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("cancel-staff-invitation-invitation-1"),
    ).not.toBeInTheDocument();
    expect(mocks.cancelInvitation).not.toHaveBeenCalled();
  });

  it("hides members from another Organization but keeps verified invitations", async () => {
    mocks.memberOrganizationId = "org-2";
    const user = userEvent.setup();
    renderTeam();
    expect(
      await screen.findByTestId("organization-team-mismatch"),
    ).toHaveAttribute("role", "alert");
    expect(screen.queryByTestId("member-name-member-1")).not.toBeInTheDocument();
    expect(screen.queryByTestId("member-email-member-1")).not.toBeInTheDocument();
    expect(screen.getByTestId("staff-member-unverified-0")).toBeVisible();
    expect(screen.getByTestId("staff-member-unverified-1")).toBeVisible();
    expect(screen.getByTestId("staff-invitation-count")).toHaveAttribute(
      "data-count",
      "2",
    );
    await user.click(await screen.findByTestId("staff-tab-invitations"));
    expect(screen.getByTestId("invitation-email-invitation-1")).toBeVisible();
    expect(
      screen.getByTestId("cancel-staff-invitation-invitation-1"),
    ).toBeEnabled();
  });

  it("renders mixed lists with only verified rows actionable", async () => {
    mocks.member2OrganizationId = "org-2";
    mocks.invitation2OrganizationId = "org-2";
    const user = userEvent.setup();
    renderTeam();
    expect(
      await screen.findByTestId("organization-team-mismatch"),
    ).toHaveAttribute("role", "alert");
    expect(screen.getByTestId("member-name-member-1")).toBeVisible();
    expect(screen.queryByTestId("member-name-member-2")).not.toBeInTheDocument();
    expect(screen.getByTestId("staff-member-unverified-1")).toBeVisible();
    expect(screen.getByTestId("staff-invitation-count")).toHaveAttribute(
      "data-count",
      "1",
    );
    await user.click(await screen.findByTestId("staff-tab-invitations"));
    expect(screen.getByTestId("invitation-email-invitation-1")).toBeVisible();
    expect(
      screen.getByTestId("cancel-staff-invitation-invitation-1"),
    ).toBeEnabled();
    expect(screen.getByTestId("staff-invitation-unverified-1")).toBeVisible();
    expect(
      screen.queryByTestId("invitation-email-invitation-2"),
    ).not.toBeInTheDocument();
  });
});
