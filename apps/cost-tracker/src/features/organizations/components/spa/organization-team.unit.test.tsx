import { ORGANIZATION_ROLES } from "@greendex/auth/permissions";
import { ORPCError } from "@orpc/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createAgent } from "@ui-sdk/react/agent";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";

import { renderWithMessages as render } from "@/__tests__/render-with-messages";
import { OrganizationPanel } from "@/features/organizations/components/spa/organization-panel";
import { OrganizationPanelProvider } from "@/features/organizations/components/spa/organization-panel-context";
import { ConfirmationProvider } from "@/features/shell/components/confirmation-provider";

const mocks = vi.hoisted(() => ({
  cancelInvitation: vi.fn(),
  updateMemberRoles: vi.fn(),
  removeMembership: vi.fn(),
  inviteMember: vi.fn(),
  notify: vi.fn(),
  invitationSent: false,
  invitationCancelled: false,
  memberOrganizationId: "org-a" as string | undefined,
  member2OrganizationId: undefined as string | undefined,
  invitationOrganizationId: "org-a" as string | undefined,
  invitation2OrganizationId: undefined as string | undefined,
  queryInputs: vi.fn(),
}));

vi.mock("@/features/shell/components/notifications", () => ({
  useNotifications: () => ({ show: mocks.notify }),
}));
vi.mock("@/lib/i18n/routing", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/lib/orpc/orpc", () => ({
  orpc: {
    organizations: { cancelInvitation: mocks.cancelInvitation },
  },
  orpcQuery: {
    organizations: {
      listMembers: {
        queryOptions: (options: { input?: unknown }) => {
          mocks.queryInputs("members", options?.input);
          return {
            queryKey: ["spa-organizations", "listMembers"],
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
                    createdAt: "2026-01-01T00:00:00.000Z",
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
                    createdAt: "2026-01-02T00:00:00.000Z",
                  },
                ],
              };
            },
          };
        },
      },
      listPendingInvitations: {
        queryOptions: (options: { input?: unknown }) => {
          mocks.queryInputs("invitations", options?.input);
          return {
            queryKey: ["spa-organizations", "listPendingInvitations"],
            queryFn: async () => {
              const invitation2OrganizationId =
                mocks.invitation2OrganizationId ?? mocks.invitationOrganizationId;
              return {
                invitations: [
                  ...(!mocks.invitationCancelled
                    ? [
                        {
                          ...(mocks.invitationOrganizationId === undefined
                            ? {}
                            : { organizationId: mocks.invitationOrganizationId }),
                          id: "invitation-1",
                          email: "pending@example.org",
                          role: ORGANIZATION_ROLES.OrganizationAdmin,
                          expiresAt: "2026-02-01T00:00:00.000Z",
                          createdAt: "2026-01-03T00:00:00.000Z",
                        },
                      ]
                    : []),
                  ...(mocks.invitationSent
                    ? [
                        {
                          ...(invitation2OrganizationId === undefined
                            ? {}
                            : { organizationId: invitation2OrganizationId }),
                          id: "invitation-2",
                          email: "new@example.org",
                          role: ORGANIZATION_ROLES.OrganizationOwner,
                          expiresAt: "2026-02-01T00:00:00.000Z",
                          createdAt: "2026-01-04T00:00:00.000Z",
                        },
                      ]
                    : []),
                ],
              };
            },
          };
        },
      },
      updateMemberRoles: {
        mutationOptions: (options: object) => ({
          mutationFn: mocks.updateMemberRoles,
          ...options,
        }),
      },
      removeMembership: {
        mutationOptions: (options: object) => ({
          mutationFn: mocks.removeMembership,
          ...options,
        }),
      },
      inviteMember: {
        mutationOptions: (options: object) => ({
          mutationKey: ["spa-invite-organization-member"],
          mutationFn: (input: unknown) => mocks.inviteMember(input),
          ...options,
        }),
      },
    },
  },
}));

import { OrganizationTeam } from "@/features/organizations/components/spa/organization-team";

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

function renderTeam(
  membershipRole: string = ORGANIZATION_ROLES.OrganizationOwner,
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ConfirmationProvider>
        <OrganizationPanelProvider>
          <div data-shell="workspace" data-panel="closed">
            <main data-shell-region="work" data-testid="team-work" tabIndex={-1}>
              <OrganizationTeam
                activeOrganizationId="org-a"
                membershipRole={membershipRole}
              />
            </main>
            <aside
              data-shell-panel="workspace"
              data-testid="team-pane"
              tabIndex={-1}
            >
              <OrganizationPanel />
            </aside>
          </div>
        </OrganizationPanelProvider>
      </ConfirmationProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.invitationSent = false;
  mocks.invitationCancelled = false;
  mocks.memberOrganizationId = "org-a";
  mocks.member2OrganizationId = undefined;
  mocks.invitationOrganizationId = "org-a";
  mocks.invitation2OrganizationId = undefined;
  mocks.cancelInvitation.mockImplementation(async () => {
    mocks.invitationCancelled = true;
    return { success: true };
  });
  mocks.inviteMember.mockImplementation(async () => {
    mocks.invitationSent = true;
    return {
      invitationId: "invitation-2",
      email: "new@example.org",
      role: ORGANIZATION_ROLES.OrganizationOwner,
      organizationId: "org-a",
    };
  });
});

it("shows both Team sections and the dates of the verified records without changing tabs", async () => {
  renderTeam();
  const team = await screen.findByTestId("spa-organization-team");
  const roster = within(team).getByTestId("spa-staff-members");
  const invitations = within(team).getByTestId("spa-staff-invitations");
  expect(within(team).queryByRole("tablist")).not.toBeInTheDocument();
  expect(within(roster).getAllByRole("listitem")).toHaveLength(2);
  const hybrid = within(roster).getByTestId("spa-staff-member-member-2");
  expect(within(hybrid).getByTestId("spa-staff-role-participant")).toBeVisible();
  expect(within(hybrid).getByTestId("spa-staff-role-admin")).toBeVisible();
  expect(
    within(roster).getByTestId("spa-staff-member-member-2").querySelector("time"),
  ).toHaveAttribute("datetime", "2026-01-02T00:00:00.000Z");
  const row = within(invitations).getByTestId(
    "spa-staff-invitation-invitation-1",
  );
  expect(
    Array.from(row.querySelectorAll("time"), (time) => time.dateTime),
  ).toEqual(["2026-01-03T00:00:00.000Z", "2026-02-01T00:00:00.000Z"]);
});

it("exposes a named Invite opener that opens the pane without a dialog", async () => {
  mocks.invitationCancelled = true;
  mocks.memberOrganizationId = "org-b";
  const agent = createAgent();
  renderTeam();
  const pane = await screen.findByTestId("team-pane");
  const openers = agent
    .snapshot()
    .filter((entry) => entry.component === "button" && !entry.offPage);
  expect(openers).toHaveLength(1);
  const [invite] = openers;
  expect(invite?.label).toBeTruthy();
  await act(async () => {
    const result = await agent.act({
      steps: [{ ref: invite!.ref, action: "press" }],
    });
    expect(result.ok).toBe(true);
  });
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(within(pane).getByTestId("spa-staff-invite-email")).toBeVisible();
  expect(
    within(screen.getByTestId("team-work")).queryByTestId(
      "spa-staff-invite-email",
    ),
  ).not.toBeInTheDocument();
  expect(pane).toHaveFocus();
});

it("opens the selected invitation in the pane before offering cancellation", async () => {
  const user = userEvent.setup();
  renderTeam();
  const work = await screen.findByTestId("team-work");
  const pane = await screen.findByTestId("team-pane");
  const row = await within(work).findByTestId(
    "spa-staff-invitation-invitation-1",
  );
  expect(
    within(row).queryByTestId("spa-cancel-staff-invitation-invitation-1"),
  ).not.toBeInTheDocument();
  await user.click(
    within(row).getByTestId("spa-manage-staff-invitation-invitation-1"),
  );
  expect(
    within(pane).getByTestId("spa-cancel-staff-invitation-invitation-1"),
  ).toBeVisible();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(mocks.cancelInvitation).not.toHaveBeenCalled();
});

it("dismisses cancellation without writing and refreshes the count after confirmation", async () => {
  const user = userEvent.setup();
  renderTeam();
  const count = await screen.findByTestId("spa-staff-invitation-count");
  expect(count).toHaveAttribute("data-count", "1");
  expect(mocks.queryInputs).toHaveBeenCalledWith("members", {
    organizationId: "org-a",
  });
  expect(mocks.queryInputs).toHaveBeenCalledWith("invitations", {
    organizationId: "org-a",
  });
  await user.click(
    screen.getByTestId("spa-manage-staff-invitation-invitation-1"),
  );
  const cancel = await screen.findByTestId(
    "spa-cancel-staff-invitation-invitation-1",
  );
  await user.click(cancel);
  const dialog = await screen.findByRole("dialog");
  await user.click(within(dialog).getByTestId("confirm-dialog-cancel"));
  await waitFor(() => expect(cancel).toHaveFocus());
  expect(mocks.cancelInvitation).not.toHaveBeenCalled();
  expect(count).toHaveAttribute("data-count", "1");
  await user.click(cancel);
  await user.click(await screen.findByTestId("confirm-dialog-execute"));

  await waitFor(() => {
    expect(mocks.cancelInvitation).toHaveBeenCalledExactlyOnceWith({
      organizationId: "org-a",
      invitationId: "invitation-1",
    });
    expect(mocks.notify).toHaveBeenCalledOnce();
  });
  expect(count).toHaveAttribute("data-count", "0");
  expect(screen.getByTestId("spa-staff-invitations-empty")).toBeVisible();
  expect(
    screen.queryByTestId("spa-staff-invitation-management"),
  ).not.toBeInTheDocument();
  expect(screen.getByTestId("team-work")).toHaveFocus();
});

it("retains verified invitation facts when cancellation fails", async () => {
  mocks.cancelInvitation.mockRejectedValueOnce(new Error("network unavailable"));
  const user = userEvent.setup();
  renderTeam();
  await user.click(
    await screen.findByTestId("spa-manage-staff-invitation-invitation-1"),
  );
  await user.click(
    await screen.findByTestId("spa-cancel-staff-invitation-invitation-1"),
  );
  await user.click(await screen.findByTestId("confirm-dialog-execute"));
  expect(
    await screen.findByTestId("spa-staff-invitation-cancel-error"),
  ).toHaveAttribute("role", "alert");
  expect(screen.getByTestId("spa-staff-invitation-count")).toHaveAttribute(
    "data-count",
    "1",
  );
  expect(screen.getByTestId("spa-staff-invitation-invitation-1")).toBeVisible();
  expect(
    screen.getByTestId("spa-cancel-staff-invitation-invitation-1"),
  ).toBeEnabled();
  expect(mocks.notify).not.toHaveBeenCalled();
});

it("invites an allowed role and refreshes pending invitations", async () => {
  const user = userEvent.setup();
  renderTeam();

  await user.click(await screen.findByTestId("spa-open-staff-invitation"));
  await user.type(
    screen.getByTestId("spa-staff-invite-email"),
    "new@example.org",
  );
  await user.click(screen.getByTestId("spa-staff-invite-role"));
  await user.click(await screen.findByTestId("spa-staff-invite-role-owner"));
  await user.click(screen.getByTestId("spa-send-staff-invitation"));

  await waitFor(() => {
    expect(screen.queryByTestId("spa-staff-invite")).not.toBeInTheDocument();
    expect(mocks.inviteMember).toHaveBeenCalledExactlyOnceWith({
      organizationId: "org-a",
      email: "new@example.org",
      role: ORGANIZATION_ROLES.OrganizationOwner,
    });
  });
  expect(screen.getByTestId("spa-staff-invitations")).toBeVisible();
  expect(
    await screen.findByTestId("spa-staff-invitation-invitation-2"),
  ).toBeVisible();
  expect(mocks.notify).toHaveBeenCalledOnce();
  expect(screen.getByTestId("spa-open-staff-invitation")).toHaveFocus();
  expect(screen.getByTestId("spa-staff-invitation-count")).toHaveAttribute(
    "data-count",
    "2",
  );
});

it.each([ORGANIZATION_ROLES.Participant, ORGANIZATION_ROLES.ProjectCoordinator])(
  "does not offer invitation authority to %s",
  async (role) => {
    renderTeam(role);
    expect(await screen.findByTestId("spa-staff-member-member-1")).toBeVisible();
    expect(
      screen.queryByTestId("spa-open-staff-invitation"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("spa-manage-staff-invitation-invitation-1"),
    ).not.toBeInTheDocument();
  },
);

it("does not let an Admin grant Owner", async () => {
  const user = userEvent.setup();
  renderTeam(ORGANIZATION_ROLES.OrganizationAdmin);
  await user.click(await screen.findByTestId("spa-open-staff-invitation"));
  await user.click(screen.getByTestId("spa-staff-invite-role"));

  expect(await screen.findByTestId("spa-staff-invite-role-admin")).toBeVisible();
  expect(
    screen.queryByTestId("spa-staff-invite-role-owner"),
  ).not.toBeInTheDocument();
});

it("keeps invitation failures inline without success feedback", async () => {
  mocks.inviteMember.mockRejectedValueOnce(new Error("network unavailable"));
  const user = userEvent.setup();
  renderTeam();
  await user.click(await screen.findByTestId("spa-open-staff-invitation"));
  await user.type(
    screen.getByTestId("spa-staff-invite-email"),
    "new@example.org",
  );
  await user.click(screen.getByTestId("spa-send-staff-invitation"));

  expect(await screen.findByTestId("spa-staff-invite-error")).toHaveAttribute(
    "role",
    "alert",
  );
  expect(screen.getByTestId("spa-staff-invite")).toBeVisible();
  expect(screen.getByTestId("spa-staff-invite-email")).toHaveValue(
    "new@example.org",
  );
  expect(mocks.notify).not.toHaveBeenCalled();
});

it("surfaces an Organization mismatch rejection inline", async () => {
  mocks.inviteMember.mockRejectedValueOnce(
    new ORPCError("CONFLICT", {
      message: "The active Organization changed.",
      data: { reason: "ORGANIZATION_CHANGED" },
    }),
  );
  const user = userEvent.setup();
  renderTeam();

  await user.click(await screen.findByTestId("spa-open-staff-invitation"));
  await user.type(
    screen.getByTestId("spa-staff-invite-email"),
    "new@example.org",
  );
  await user.click(screen.getByTestId("spa-send-staff-invitation"));

  expect(await screen.findByTestId("spa-staff-invite-error")).toHaveAttribute(
    "role",
    "alert",
  );
  expect(screen.getByTestId("spa-staff-invite")).toBeVisible();
  expect(mocks.notify).not.toHaveBeenCalled();
});

it("hides fetched invitations from another Organization", async () => {
  mocks.invitationOrganizationId = "org-b";
  renderTeam();

  expect(
    await screen.findByTestId("spa-organization-team-mismatch"),
  ).toHaveAttribute("role", "alert");
  expect(screen.getByTestId("spa-member-name-member-1")).toBeVisible();
  expect(screen.getByTestId("spa-staff-invitation-count")).toHaveAttribute(
    "data-count",
    "0",
  );
  expect(screen.getByTestId("spa-staff-invitations-empty")).toBeVisible();
  expect(
    screen.queryByTestId("spa-invitation-email-invitation-1"),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByTestId("spa-manage-staff-invitation-invitation-1"),
  ).not.toBeInTheDocument();
  expect(mocks.cancelInvitation).not.toHaveBeenCalled();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("hides members from another Organization but keeps verified invitations", async () => {
  mocks.memberOrganizationId = "org-b";
  renderTeam();

  expect(
    await screen.findByTestId("spa-organization-team-mismatch"),
  ).toHaveAttribute("role", "alert");
  expect(
    screen.queryByTestId("spa-member-name-member-1"),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByTestId("spa-member-email-member-1"),
  ).not.toBeInTheDocument();
  expect(screen.queryByTestId("spa-staff-role-owner")).not.toBeInTheDocument();
  expect(screen.getByTestId("spa-staff-invitation-count")).toHaveAttribute(
    "data-count",
    "1",
  );
  expect(
    await screen.findByTestId("spa-invitation-email-invitation-1"),
  ).toBeVisible();
  expect(
    screen.getByTestId("spa-manage-staff-invitation-invitation-1"),
  ).toBeEnabled();
});

it("hides rows without an Organization id from an older server", async () => {
  mocks.memberOrganizationId = undefined;
  mocks.invitationOrganizationId = undefined;
  renderTeam();

  expect(
    await screen.findByTestId("spa-organization-team-mismatch"),
  ).toHaveAttribute("role", "alert");
  expect(screen.getByTestId("spa-staff-invitation-count")).toHaveAttribute(
    "data-count",
    "0",
  );
  expect(
    screen.queryByTestId("spa-member-name-member-1"),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByTestId("spa-member-email-member-1"),
  ).not.toBeInTheDocument();
  expect(screen.queryByTestId("spa-staff-role-owner")).not.toBeInTheDocument();
  expect(screen.getByTestId("spa-staff-invitations-empty")).toBeVisible();
  expect(
    within(screen.getByTestId("spa-staff-members")).queryByRole("list"),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByTestId("spa-invitation-email-invitation-1"),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByTestId("spa-manage-staff-invitation-invitation-1"),
  ).not.toBeInTheDocument();
  expect(mocks.cancelInvitation).not.toHaveBeenCalled();
});

it.each([undefined, "org-b"])(
  "does not report success when the invitation response echoes %s",
  async (echo) => {
    mocks.inviteMember.mockResolvedValueOnce({
      invitationId: "invitation-2",
      email: "new@example.org",
      role: ORGANIZATION_ROLES.OrganizationOwner,
      ...(echo === undefined ? {} : { organizationId: echo }),
    });
    const user = userEvent.setup();
    renderTeam();

    await user.click(await screen.findByTestId("spa-open-staff-invitation"));
    await user.type(
      screen.getByTestId("spa-staff-invite-email"),
      "new@example.org",
    );
    await user.click(screen.getByTestId("spa-staff-invite-role"));
    await user.click(await screen.findByTestId("spa-staff-invite-role-owner"));
    await user.click(screen.getByTestId("spa-send-staff-invitation"));

    expect(await screen.findByTestId("spa-staff-invite-error")).toHaveAttribute(
      "role",
      "alert",
    );
    expect(screen.getByTestId("spa-staff-invite")).toBeVisible();
    expect(screen.getByTestId("spa-staff-invite-email")).toHaveValue(
      "new@example.org",
    );
    expect(mocks.notify).not.toHaveBeenCalled();
  },
);

it("renders mixed lists with only verified rows actionable", async () => {
  mocks.member2OrganizationId = "org-b";
  mocks.invitation2OrganizationId = "org-b";
  mocks.invitationSent = true;
  renderTeam();

  expect(
    await screen.findByTestId("spa-organization-team-mismatch"),
  ).toHaveAttribute("role", "alert");
  expect(screen.getByTestId("spa-member-name-member-1")).toBeVisible();
  expect(
    screen.queryByTestId("spa-member-name-member-2"),
  ).not.toBeInTheDocument();
  expect(screen.getByTestId("spa-staff-invitation-count")).toHaveAttribute(
    "data-count",
    "1",
  );
  expect(
    await screen.findByTestId("spa-invitation-email-invitation-1"),
  ).toBeVisible();
  expect(
    screen.getByTestId("spa-manage-staff-invitation-invitation-1"),
  ).toBeEnabled();
  expect(
    screen.queryByTestId("spa-invitation-email-invitation-2"),
  ).not.toBeInTheDocument();
});

it("exposes a named Membership opener to an Admin only for eligible rows", async () => {
  const agent = createAgent();
  renderTeam(ORGANIZATION_ROLES.OrganizationAdmin);
  const opener = await screen.findByTestId("spa-manage-member-member-2");
  expect(
    screen.queryByTestId("spa-manage-member-member-1"),
  ).not.toBeInTheDocument();
  const button = agent
    .snapshot()
    .find(
      (entry) =>
        entry.component === "button" &&
        entry.label === opener.getAttribute("aria-label") &&
        !entry.offPage,
    );
  expect(button?.label).toBeTruthy();
  await act(async () => {
    const result = await agent.act({
      steps: [{ ref: button!.ref, action: "press" }],
    });
    expect(result.ok).toBe(true);
  });
  const pane = within(screen.getByTestId("team-pane"));
  expect(pane.getByTestId("spa-managed-member-email-member-2")).toBeVisible();
  expect(pane.getByTestId("spa-member-role-admin")).toBeChecked();
  expect(pane.getByTestId("spa-member-role-participant")).toBeChecked();
  expect(pane.queryByTestId("spa-member-role-owner")).not.toBeInTheDocument();
  expect(pane.getByTestId("spa-remove-membership")).toBeEnabled();
});
