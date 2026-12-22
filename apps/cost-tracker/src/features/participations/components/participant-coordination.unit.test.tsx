import { ORGANIZATION_ROLES } from "@greendex/auth/permissions";
import { ORPCError } from "@orpc/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Suspense } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithMessages as render } from "@/__tests__/render-with-messages";
import { createQueryClient } from "@/lib/tanstack-react-query/client";
import deMessages from "@/messages/de/participations.json" with { type: "json" };

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  list: vi.fn(),
  searchOnboarded: vi.fn(),
  remove: vi.fn(),
  revoke: vi.fn(),
  assign: vi.fn(),
  issueInvitation: vi.fn(),
  reissueInvitation: vi.fn(),
  createRegistrationLink: vi.fn(),
  setInvitationOpen: vi.fn(),
  setRegistrationLinkOpen: vi.fn(),
  members: vi.fn(),
  reviews: vi.fn(),
  progress: vi.fn().mockResolvedValue([]),
}));

const browserSession = vi.hoisted(() => ({
  userId: "user-1",
  activeOrganizationId: "partner-1" as string | null,
  role: null as string | null,
}));

vi.mock("@/lib/auth-client", async () => {
  const { createAuthClientMock } = await import("@/__tests__/auth-client-mock");
  return { authClient: createAuthClientMock(browserSession) };
});

vi.mock("@/lib/orpc/orpc", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/orpc/orpc")>();
  return {
    ...original,
    orpc: {
      projectPartnerships: {
        removePartnerCoordinator: mocks.revoke,
        assignPartnerCoordinator: mocks.assign,
      },
      participantOnboarding: {
        issueInvitation: mocks.issueInvitation,
        reissueInvitation: mocks.reissueInvitation,
        createRegistrationLink: mocks.createRegistrationLink,
        setInvitationOpen: mocks.setInvitationOpen,
        setRegistrationLinkOpen: mocks.setRegistrationLinkOpen,
      },
      participations: {
        create: mocks.create,
        searchOnboarded: mocks.searchOnboarded,
        remove: mocks.remove,
      },
    },
    orpcQuery: {
      organizations: {
        listMembers: {
          queryOptions: () => ({
            queryKey: ["organizer-members"],
            queryFn: mocks.members,
            retry: false,
          }),
        },
      },
      projects: original.orpcQuery.projects,
      groupOrganizerInvitations: {
        list: {
          queryOptions: () => ({
            queryKey: ["organizer-invitations"],
            queryFn: async () => [],
          }),
        },
      },
      duplicateReviews: {
        list: {
          queryKey: original.orpcQuery.duplicateReviews.list.queryKey,
          queryOptions: (
            ...args: Parameters<
              typeof original.orpcQuery.duplicateReviews.list.queryOptions
            >
          ) => ({
            ...original.orpcQuery.duplicateReviews.list.queryOptions(...args),
            queryFn: mocks.reviews,
          }),
        },
      },
      participations: {
        listOnboardingProgress: {
          queryKey:
            original.orpcQuery.participations.listOnboardingProgress.queryKey,
          queryOptions: (
            ...args: Parameters<
              typeof original.orpcQuery.participations.listOnboardingProgress.queryOptions
            >
          ) => ({
            ...original.orpcQuery.participations.listOnboardingProgress.queryOptions(
              ...args,
            ),
            queryFn: mocks.progress,
          }),
        },
        listPartnership: {
          queryKey: (
            ...args: Parameters<
              typeof original.orpcQuery.participations.listPartnership.queryKey
            >
          ) =>
            original.orpcQuery.participations.listPartnership.queryKey(...args),
          queryOptions: (
            ...args: Parameters<
              typeof original.orpcQuery.participations.listPartnership.queryOptions
            >
          ) => ({
            ...original.orpcQuery.participations.listPartnership.queryOptions(
              ...args,
            ),
            queryFn: mocks.list,
          }),
        },
      },
    },
  };
});

vi.mock("@/components/ui/popover", async () => {
  const { createContext, useContext, cloneElement, useState } =
    await import("react");
  const Context = createContext({
    open: false,
    onOpenChange: (_open: boolean) => {},
  });
  return {
    Popover: ({
      children,
      open,
      onOpenChange,
    }: {
      children: React.ReactNode;
      open?: boolean;
      onOpenChange?: (open: boolean) => void;
    }) => {
      const [internalOpen, setInternalOpen] = useState(false);
      return (
        <Context.Provider
          value={{
            open: open ?? internalOpen,
            onOpenChange: onOpenChange ?? setInternalOpen,
          }}
        >
          {children}
        </Context.Provider>
      );
    },
    PopoverTrigger: ({
      render,
      children,
    }: {
      render: React.ReactElement;
      children?: React.ReactNode;
    }) => {
      const { onOpenChange } = useContext(Context);
      return cloneElement(
        render as React.ReactElement<{
          onClick: () => void;
          children?: React.ReactNode;
        }>,
        {
          onClick: () => onOpenChange(true),
          ...(children === undefined ? {} : { children }),
        },
      );
    },
    PopoverContent: ({ children, ...props }: React.ComponentProps<"div">) =>
      useContext(Context).open ? <div {...props}>{children}</div> : null,
  };
});

import { ProjectDataErrorBoundary } from "@/components/query-data-error-boundary";
import { ParticipantCoordination } from "@/features/participations/components/participant-coordination";
import { ParticipantCoordinationFrame } from "@/features/participations/components/participant-coordination-frame";
import { ParticipantInvitations } from "@/features/participations/components/participant-invitation-sections";
import type { LanguageCode } from "@/lib/i18n/types";
import { orpcQuery } from "@/lib/orpc/orpc";

async function renderCoordination(locale: LanguageCode = "en-GB") {
  const client = createQueryClient();
  const data = await client.query(
    orpcQuery.participations.listPartnership.queryOptions({
      input: { partnershipId: "own-partnership" },
      meta: { costTrackerORPC: true },
    }),
  );
  render(
    <QueryClientProvider client={client}>
      <ParticipantCoordinationFrame
        description=""
        action={
          data.entryContext &&
          browserSession.activeOrganizationId ===
            data.entryContext.partnerOrganizationId &&
          browserSession.role !== ORGANIZATION_ROLES.ProjectCoordinator
            ? {
                userId: data.entryContext.userId,
                organizationId: data.entryContext.partnerOrganizationId,
                archived: Boolean(data.projectArchived),
              }
            : undefined
        }
      >
        <ParticipantCoordination partnershipId="own-partnership" />
      </ParticipantCoordinationFrame>
    </QueryClientProvider>,
    { locale },
  );
  return client;
}

async function selectRegisteredUser(
  user: ReturnType<typeof userEvent.setup>,
  id: string,
) {
  await user.click(await screen.findByTestId("add-registered-person"));
  await user.click(screen.getByTestId("entity-combobox-trigger"));
  await user.type(screen.getByTestId("entity-search"), id);
  await waitFor(() =>
    expect(mocks.searchOnboarded).toHaveBeenCalledWith({
      partnershipId: "own-partnership",
      search: id,
    }),
  );
  await user.click(await screen.findByTestId(`entity-option-${id}`));
}

describe("ParticipantCoordination", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    Element.prototype.scrollIntoView = vi.fn();
    browserSession.userId = "user-1";
    browserSession.activeOrganizationId = "partner-1";
    browserSession.role = ORGANIZATION_ROLES.OrganizationOwner;
    mocks.members.mockReset().mockResolvedValue({
      members: [
        {
          userId: "organizer-1",
          name: "Organizer One",
          email: "organizer@example.org",
          role: "admin",
        },
      ],
    });
    mocks.reviews.mockReset().mockResolvedValue([
      {
        id: "review-open",
        partnershipId: "own-partnership",
        candidateEmail: "review@example.org",
        status: "open",
        existingParticipationId: "person-1",
        decision: null,
      },
      {
        id: "review-assigned",
        partnershipId: "own-partnership",
        candidateEmail: "assigned@example.org",
        status: "assigned",
        existingParticipationId: "person-1",
        assignedToUserId: "user-1",
        decision: null,
      },
    ]);
    mocks.list.mockReset().mockResolvedValue({
      projectName: "Own Project",
      organizationNames: { host: "Host Org", partner: "Partner Org" },
      participations: [
        {
          id: "person-1",
          projectId: "project-1",
          representedOrganizationId: "partner-1",
          displayName: "Own Person",
          email: "own@example.org",
          userId: "user-1",
          country: null,
        },
      ],
      invitations: [
        {
          invitationId: "invite-1",
          email: "pending@example.org",
          status: "pending",
        },
      ],
      registrationLinks: [{ id: "link-1", enabled: true }],
      organizerCount: 1,
      entryContext: {
        userId: "user-1",
        partnerOrganizationId: "partner-1",
        hostOrganizationId: "host-1",
        assignedCoordinator: false,
      },
    });
    mocks.create.mockReset();
    mocks.searchOnboarded.mockReset().mockResolvedValue([
      { id: "user-existing", name: "Existing Candidate" },
      { id: "host-user", name: "Host Candidate" },
    ]);
    mocks.remove.mockReset();
    mocks.progress.mockReset().mockResolvedValue([]);
    mocks.revoke.mockReset();
    mocks.assign.mockReset();
    mocks.issueInvitation
      .mockReset()
      .mockResolvedValue({ invitationId: "invite-2", delivery: "sent" });
    mocks.reissueInvitation
      .mockReset()
      .mockResolvedValue({ invitationId: "invite-3", delivery: "failed" });
    mocks.createRegistrationLink
      .mockReset()
      .mockResolvedValue({ id: "new-link", secret: "one-time-secret" });
    mocks.setInvitationOpen.mockReset().mockResolvedValue({ open: false });
    mocks.setRegistrationLinkOpen.mockReset().mockResolvedValue({ open: false });
  });

  it("filters larger lists by name, email and agreement participation ID", async () => {
    const base = await mocks.list();
    const people = Array.from({ length: 7 }, (_, index) => ({
      ...base.participations[0],
      id: `person-${index}`,
      displayName: `Person ${index}`,
      email: `person${index}@example.org`,
    }));
    mocks.list.mockResolvedValue({ ...base, participations: people });
    mocks.progress.mockResolvedValue([
      {
        participationId: "person-1",
        email: "different@example.org",
        agreement: "current",
      },
      {
        participationId: "person-2",
        email: "person1@example.org",
        agreement: "missing",
      },
    ]);
    const user = userEvent.setup();
    await renderCoordination();
    await waitFor(() =>
      expect(screen.getByTestId("joined-participant-agreement")).toBeEnabled(),
    );
    await user.selectOptions(
      screen.getByTestId("joined-participant-agreement"),
      "current",
    );
    expect(
      await screen.findByTestId("joined-participant-person-1"),
    ).toBeVisible();
    expect(
      screen.queryByTestId("joined-participant-person-2"),
    ).not.toBeInTheDocument();
    await user.selectOptions(
      screen.getByTestId("joined-participant-agreement"),
      "all",
    );
    await user.type(
      screen.getByTestId("joined-participant-search"),
      "person2@example.org",
    );
    expect(screen.getByTestId("joined-participant-person-2")).toBeVisible();
    expect(
      screen.queryByTestId("joined-participant-person-1"),
    ).not.toBeInTheDocument();
  });

  it.each([
    { error: new Error("unavailable"), retry: true },
    { error: new ORPCError("FORBIDDEN"), retry: false },
  ])(
    "keeps active search results when agreement progress fails (retry: $retry)",
    async ({ error, retry }) => {
      const base = await mocks.list();
      mocks.list.mockResolvedValue({
        ...base,
        participations: Array.from({ length: 7 }, (_, index) => ({
          ...base.participations[0],
          id: `person-${index}`,
          displayName: `Person ${index}`,
        })),
      });
      const progressRows = [
        { participationId: "person-0", agreement: "current" },
        { participationId: "person-1", agreement: "missing" },
      ];
      mocks.progress.mockResolvedValueOnce(progressRows);
      const client = await renderCoordination();
      const user = userEvent.setup();
      const filter = screen.getByTestId("joined-participant-agreement");
      await waitFor(() => expect(filter).toBeEnabled());
      await user.selectOptions(filter, "current");
      await user.type(
        screen.getByTestId("joined-participant-search"),
        "Person 1",
      );
      const joined = within(screen.getByTestId("joined-participants"));
      const notice = within(joined.getByRole("list")).getByRole("listitem");
      expect(notice).toBeVisible();
      expect(notice.querySelector('[data-slot="card"]')).toBeVisible();
      expect(within(notice).queryByRole("link")).not.toBeInTheDocument();
      expect(
        joined.queryByTestId("joined-participants-empty"),
      ).not.toBeInTheDocument();

      mocks.progress.mockRejectedValueOnce(error);
      await act(() =>
        client.invalidateQueries({
          queryKey: orpcQuery.participations.listOnboardingProgress.queryKey({
            input: { partnershipId: "own-partnership" },
          }),
        }),
      );
      const unavailable = await screen.findByTestId(
        "agreement-progress-unavailable",
      );
      expect(filter).toBeDisabled();
      expect(filter).toHaveValue("all");
      expect(screen.getByTestId("joined-participant-person-1")).toBeVisible();
      expect(
        screen.queryByTestId("joined-participant-person-0"),
      ).not.toBeInTheDocument();
      if (retry) {
        mocks.progress.mockResolvedValueOnce(progressRows);
        await user.click(within(unavailable).getByRole("button"));
        await waitFor(() => expect(filter).toBeEnabled());
        expect(filter).toHaveValue("current");
        expect(
          screen.queryByTestId("joined-participant-person-1"),
        ).not.toBeInTheDocument();
        await user.clear(screen.getByTestId("joined-participant-search"));
        expect(screen.getByTestId("joined-participant-person-0")).toBeVisible();
        expect(
          screen.queryByTestId("joined-participant-person-1"),
        ).not.toBeInTheDocument();
      } else {
        expect(within(unavailable).queryByRole("button")).not.toBeInTheDocument();
      }
    },
  );

  it("keeps search usable while agreement progress is loading", async () => {
    const base = await mocks.list();
    mocks.list.mockResolvedValue({
      ...base,
      participations: Array.from({ length: 7 }, (_, index) => ({
        ...base.participations[0],
        id: `person-${index}`,
        displayName: `Person ${index}`,
      })),
    });
    const progress = Promise.withResolvers<[]>();
    mocks.progress.mockReturnValue(progress.promise);
    const user = userEvent.setup();
    await renderCoordination();
    const filter = screen.getByTestId("joined-participant-agreement");
    expect(filter).toBeDisabled();
    const joined = within(screen.getByTestId("joined-participants"));
    expect(joined.getByRole("status")).toBeVisible();
    expect(
      joined.queryByTestId("agreement-progress-unavailable"),
    ).not.toBeInTheDocument();
    await user.type(screen.getByTestId("joined-participant-search"), "Person 1");
    expect(screen.getByTestId("joined-participant-person-1")).toBeVisible();
    expect(screen.queryByTestId("joined-participant-person-0")).toBeNull();
    await act(async () => progress.resolve([]));
    await waitFor(() => expect(filter).toBeEnabled());
    expect(joined.queryByRole("status")).not.toBeInTheDocument();
  });

  it("shows ordered tabs, both add dialogs and copies a new link", async () => {
    const user = userEvent.setup();
    await renderCoordination();
    expect(screen.getAllByRole("tab")).toEqual(
      (
        ["participations", "invitations", "organizers", "duplicates"] as const
      ).map((key) => screen.getByTestId(`participation-tab-${key}`)),
    );
    expect(
      screen.getByTestId("participation-tab-participations"),
    ).toHaveAttribute("aria-selected", "true");
    expect(
      screen
        .getByTestId("participation-tab-invitations")
        .querySelector("[data-count]"),
    ).toHaveAttribute("data-count", "2");
    await waitFor(() =>
      expect(
        screen
          .getByTestId("participation-tab-duplicates")
          .querySelector("[data-count]"),
      ).toHaveAttribute("data-count", "2"),
    );
    await user.click(await screen.findByTestId("add-registered-person"));
    expect(
      within(screen.getByRole("dialog")).getByTestId("participation-user-picker"),
    ).toBeVisible();
    await user.keyboard("{Escape}");
    await user.click(await screen.findByTestId("invite-person-email"));
    expect(screen.getByTestId("participant-invitation-email")).toBeVisible();
    await user.keyboard("{Escape}");
    await user.click(screen.getByTestId("participation-tab-invitations"));
    expect(screen.getByTestId("participant-invitation-invite-1")).toBeVisible();
    expect(screen.getByTestId("create-registration-link")).toBeVisible();
    await user.click(screen.getByTestId("create-registration-link"));
    const link = await screen.findByTestId("new-registration-link");
    await user.click(screen.getByTestId("copy-new-registration-link"));
    expect(await navigator.clipboard.readText()).toBe(
      (link as HTMLInputElement).value,
    );
  });

  it("keeps archived Participation actions disabled and explains why via keyboard", async () => {
    const data = await mocks.list();
    mocks.list.mockResolvedValue({
      ...data,
      projectArchived: true,
      participations: [
        ...data.participations,
        ...Array.from({ length: 6 }, (_, index) => ({
          ...data.participations[0],
          id: `other-${index}`,
          displayName: `Other person ${index}`,
        })),
      ],
    });
    const user = userEvent.setup();
    await renderCoordination();
    expect(screen.getByTestId("add-registered-person")).toBeDisabled();
    await user.click(screen.getByTestId("participation-tab-invitations"));
    expect(screen.getByTestId("create-registration-link")).toBeDisabled();
    await user.click(screen.getByTestId("participation-tab-participations"));
    expect(screen.getByTestId("remove-participation-person-1")).toBeDisabled();
    const search = screen.getByTestId("joined-participant-search");
    await user.type(search, "Own Person");
    expect(screen.getByTestId("participant-details-person-1")).toHaveAttribute(
      "href",
      "/en-GB/partnerships/own-partnership/participations/person-1",
    );
    expect(
      screen.queryByTestId("joined-participant-other-0"),
    ).not.toBeInTheDocument();
    const agreement = screen.getByTestId("joined-participant-agreement");
    await waitFor(() => expect(agreement).toBeEnabled());
    await user.selectOptions(agreement, "current");
    expect(
      screen.queryByTestId("joined-participant-person-1"),
    ).not.toBeInTheDocument();
    const trigger = screen.getByTestId("archive-explanation-trigger");
    trigger.focus();
    await user.keyboard("{Enter}");
    expect(
      await screen.findByTestId("archive-explanation-content"),
    ).toBeVisible();
  });

  it("allows read retries on an archived Project", async () => {
    const data = await mocks.list();
    mocks.list.mockResolvedValue({ ...data, projectArchived: true });
    mocks.members.mockRejectedValueOnce(new Error("unavailable"));
    mocks.reviews.mockRejectedValueOnce(new Error("unavailable"));
    const user = userEvent.setup();
    await renderCoordination();
    await user.click(screen.getByTestId("participation-tab-organizers"));
    await user.click(await screen.findByTestId("registered-users-retry"));
    expect(await screen.findByTestId("revoke-group-organizer")).toBeDisabled();
    await user.click(screen.getByTestId("participation-tab-duplicates"));
    await user.click(await screen.findByTestId("review-tasks-retry"));
    expect(await screen.findByTestId("review-task-assign")).toBeDisabled();
  });

  it.each([
    new ORPCError("FORBIDDEN", {
      data: { reason: "PARTNER_DUPLICATE_REVIEW_REQUIRED" },
    }),
    new ORPCError("FORBIDDEN"),
    new ORPCError("UNAUTHORIZED"),
  ])("does not offer a retry for an authorization refusal", async (error) => {
    mocks.reviews.mockRejectedValue(error);
    const user = userEvent.setup();
    await renderCoordination();
    await user.click(screen.getByTestId("participation-tab-duplicates"));
    const tasks = await screen.findByTestId("review-tasks");
    expect(await within(tasks).findByRole("alert")).toBeVisible();
    expect(
      within(tasks).queryByTestId("review-tasks-retry"),
    ).not.toBeInTheDocument();
  });

  it("shows the trusted Partner restriction without offering retry", async () => {
    mocks.reviews.mockRejectedValue(
      new ORPCError("FORBIDDEN", {
        data: { reason: "PARTNER_DUPLICATE_REVIEW_REQUIRED" },
      }),
    );
    const user = userEvent.setup();
    await renderCoordination();
    await user.click(screen.getByTestId("participation-tab-duplicates"));
    const tasks = await screen.findByTestId("review-tasks");
    expect(await within(tasks).findByRole("alert")).toHaveAttribute(
      "data-error-key",
      "PARTNER_DUPLICATE_REVIEW_REQUIRED",
    );
    expect(
      within(tasks).queryByTestId("review-tasks-retry"),
    ).not.toBeInTheDocument();
  });

  it("keeps a newly created registration link readable after archive", async () => {
    const user = userEvent.setup();
    const client = await renderCoordination();
    await user.click(screen.getByTestId("participation-tab-invitations"));
    await user.click(screen.getByTestId("create-registration-link"));
    expect(await screen.findByTestId("new-registration-link")).toBeEnabled();
    const data = await mocks.list();
    act(() => {
      client.setQueryData(
        orpcQuery.participations.listPartnership.queryOptions({
          input: { partnershipId: "own-partnership" },
          meta: { costTrackerORPC: true },
        }).queryKey,
        { ...data, projectArchived: true },
      );
    });
    expect(await screen.findByTestId("create-registration-link")).toBeDisabled();
    expect(screen.getByTestId("new-registration-link")).toBeEnabled();
  });

  it("keeps a cancelled Participation and disables removal while executing", async () => {
    mocks.remove.mockImplementation(() => new Promise(() => {}));
    const user = userEvent.setup();
    await renderCoordination();
    const trigger = screen.getByTestId("remove-participation-person-1");
    await user.click(trigger);
    await user.click(
      within(await screen.findByRole("dialog")).getByTestId(
        "confirm-dialog-cancel",
      ),
    );
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(trigger).toBeEnabled();
    await user.click(trigger);
    await user.click(
      within(screen.getByRole("dialog")).getByTestId("confirm-dialog-execute"),
    );
    expect(mocks.remove).toHaveBeenCalledExactlyOnceWith({
      partnershipId: "own-partnership",
      id: "person-1",
    });
    expect(trigger).toBeDisabled();
  });

  it("offers Group Organizer Invitations alongside direct assignment on the protected Participation page", async () => {
    const user = userEvent.setup();
    await renderCoordination();
    await user.click(screen.getByTestId("participation-tab-organizers"));
    expect(await screen.findByTestId("group-organizer-select")).toBeVisible();
    expect(
      await screen.findByTestId("group-organizer-invite-email"),
    ).toBeEnabled();
    expect(screen.getByTestId("issue-group-organizer-invitation")).toBeEnabled();
  });

  it("refreshes the organizer count after assignment and revocation", async () => {
    const initial = await mocks.list();
    let count = 1;
    mocks.list.mockImplementation(async () => ({
      ...initial,
      organizerCount: count,
    }));
    mocks.assign.mockImplementation(async () => {
      count = 2;
      return { assigned: true };
    });
    mocks.revoke.mockImplementation(async () => {
      count = 1;
      return { removed: true };
    });
    const user = userEvent.setup();
    await renderCoordination();
    const tab = screen.getByTestId("participation-tab-organizers");
    expect(tab.querySelector("[data-count]")).toHaveAttribute("data-count", "1");
    await user.click(tab);
    await user.click(await screen.findByTestId("group-organizer-select"));
    await user.click(
      await screen.findByTestId("group-organizer-option-organizer-1"),
    );
    await user.click(screen.getByTestId("assign-group-organizer"));
    await waitFor(() =>
      expect(tab.querySelector("[data-count]")).toHaveAttribute(
        "data-count",
        "2",
      ),
    );
    await user.click(screen.getByTestId("revoke-group-organizer"));
    await user.click(
      within(screen.getByRole("dialog")).getByTestId("confirm-dialog-execute"),
    );
    await waitFor(() =>
      expect(tab.querySelector("[data-count]")).toHaveAttribute(
        "data-count",
        "1",
      ),
    );
  });

  it("keeps a dismissed Group Organizer assignment and disables revocation while executing", async () => {
    mocks.revoke.mockImplementation(() => new Promise(() => {}));
    const user = userEvent.setup();
    await renderCoordination();
    await user.click(screen.getByTestId("participation-tab-organizers"));
    await user.click(await screen.findByTestId("group-organizer-select"));
    await user.click(
      await screen.findByTestId("group-organizer-option-organizer-1"),
    );
    const trigger = screen.getByTestId("revoke-group-organizer");
    await user.click(trigger);
    await user.keyboard("{Escape}");
    expect(mocks.revoke).not.toHaveBeenCalled();
    expect(trigger).toBeEnabled();
    await user.click(trigger);
    await user.click(
      within(screen.getByRole("dialog")).getByTestId("confirm-dialog-execute"),
    );
    expect(mocks.revoke).toHaveBeenCalledExactlyOnceWith({
      partnershipId: "own-partnership",
      userId: "organizer-1",
    });
    expect(trigger).toBeDisabled();
  });

  it("dismisses an open organizer confirmation when the Project is archived", async () => {
    const user = userEvent.setup();
    const client = await renderCoordination();
    await user.click(screen.getByTestId("participation-tab-organizers"));
    await user.click(await screen.findByTestId("group-organizer-select"));
    await user.click(
      await screen.findByTestId("group-organizer-option-organizer-1"),
    );
    await user.click(screen.getByTestId("revoke-group-organizer"));
    expect(screen.getByRole("dialog")).toBeVisible();
    const data = await mocks.list();
    act(() => {
      client.setQueryData(
        orpcQuery.participations.listPartnership.queryOptions({
          input: { partnershipId: "own-partnership" },
          meta: { costTrackerORPC: true },
        }).queryKey,
        { ...data, projectArchived: true },
      );
    });
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(mocks.revoke).not.toHaveBeenCalled();
    expect(await screen.findByTestId("revoke-group-organizer")).toBeDisabled();
  });

  it("dismisses an open Participation removal when the Project is archived", async () => {
    const user = userEvent.setup();
    const client = await renderCoordination();
    await user.click(screen.getByTestId("remove-participation-person-1"));
    expect(screen.getByRole("dialog")).toBeVisible();
    const data = await mocks.list();
    act(() => {
      client.setQueryData(
        orpcQuery.participations.listPartnership.queryOptions({
          input: { partnershipId: "own-partnership" },
          meta: { costTrackerORPC: true },
        }).queryKey,
        { ...data, projectArchived: true },
      );
    });
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(screen.getByTestId("remove-participation-person-1")).toBeDisabled();
    expect(mocks.remove).not.toHaveBeenCalled();
  });

  it("disables all removal buttons while a confirmed removal is pending", async () => {
    const data = await mocks.list();
    mocks.list.mockResolvedValue({
      ...data,
      participations: [
        ...data.participations,
        { ...data.participations[0], id: "another-person" },
      ],
    });
    const removal = Promise.withResolvers<void>();
    mocks.remove.mockReturnValue(removal.promise);
    const user = userEvent.setup();
    await renderCoordination();

    await user.click(screen.getByTestId("remove-participation-person-1"));
    await user.click(screen.getByTestId("confirm-dialog-execute"));
    await waitFor(() => {
      expect(screen.getByTestId("remove-participation-person-1")).toBeDisabled();
      expect(
        screen.getByTestId("remove-participation-another-person"),
      ).toBeDisabled();
    });
    await act(async () => removal.resolve());
    await waitFor(() => {
      expect(
        screen.getByTestId("remove-participation-another-person"),
      ).toBeEnabled();
    });
  });

  it("renders only the server-scoped Partnership response with honest joined and invitation states", async () => {
    await renderCoordination();
    expect(mocks.list).toHaveBeenCalledOnce();
    const header = screen.getByTestId("project-participations");
    expect(
      within(
        within(header).getByTestId("participation-project-header"),
      ).getByRole("heading", { level: 2 }),
    ).toHaveAttribute("data-project-name", "Own Project");
    expect(header.querySelector("[data-host-name]")).toHaveAttribute(
      "data-host-name",
      "Host Org",
    );
    expect(header.querySelector("[data-partner-name]")).not.toBeInTheDocument();
    expect(
      within(header).queryByTestId("project-metrics"),
    ).not.toBeInTheDocument();
    const participants = screen.getByTestId("joined-participants");
    expect(within(participants).getAllByRole("listitem")).toHaveLength(1);
    const participant = within(participants).getByTestId(
      "joined-participant-person-1",
    );
    const personName = "Own Person";
    expect(
      within(participant).getByRole("heading", { name: personName }),
    ).toBeInTheDocument();
    expect(
      participant.querySelector('[data-field-value="own@example.org"]'),
    ).toBeInTheDocument();
    expect(
      within(participant).getByTestId("participant-details-person-1"),
    ).toHaveAttribute(
      "href",
      "/en-GB/partnerships/own-partnership/participations/person-1",
    );
    expect(within(participant).getAllByRole("button")).toHaveLength(1);
    expect(
      participant.querySelector('[data-participation-state="joined"]'),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByTestId("participation-tab-invitations"));
    expect(screen.getByTestId("participant-invitation-invite-1")).toHaveAttribute(
      "data-invitation-status",
      "pending",
    );
  });

  it("does not render a foreign Partnership when the server denies the list", async () => {
    mocks.list.mockRejectedValue(new ORPCError("FORBIDDEN"));
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const client = createQueryClient();
    client.setDefaultOptions({ queries: { retry: false } });
    render(
      <QueryClientProvider client={client}>
        <ParticipantCoordinationFrame description="">
          <ProjectDataErrorBoundary resource="Project Participations">
            <Suspense fallback={<p>Loading Participants</p>}>
              <ParticipantCoordination partnershipId="foreign-partnership" />
            </Suspense>
          </ProjectDataErrorBoundary>
        </ParticipantCoordinationFrame>
      </QueryClientProvider>,
    );
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveAttribute("data-testid", "data-error-fallback");
    expect(within(alert).getByTestId("retry-project-data")).toBeEnabled();
    expect(screen.queryByTestId("joined-participants")).not.toBeInTheDocument();
    consoleError.mockRestore();
  });

  it("surfaces an actionable review request only for a validated duplicate reason", async () => {
    mocks.create.mockRejectedValue(
      new ORPCError("CONFLICT", {
        message: "hostile remote text",
        data: { reason: "PARTICIPATION_DUPLICATE" },
      }),
    );
    const user = userEvent.setup();
    await renderCoordination();
    await selectRegisteredUser(user, "user-existing");
    await user.click(screen.getByTestId("participation-add"));
    expect(mocks.create).toHaveBeenCalledWith({
      partnershipId: "own-partnership",
      userId: "user-existing",
    });
    const notice = await screen.findByRole("alert");
    expect(notice).toHaveAttribute("data-feedback-outcome", "duplicate-review");
    expect(screen.getByTestId("joined-participant-person-1")).toBeInTheDocument();
  });

  it("keeps generic BAD_REQUEST feedback separate from duplicate recovery", async () => {
    mocks.create.mockRejectedValue(
      new ORPCError("BAD_REQUEST", { message: "database secret" }),
    );
    const user = userEvent.setup();
    await renderCoordination();
    await selectRegisteredUser(user, "user-existing");
    await user.click(screen.getByTestId("participation-add"));
    const notice = await screen.findByRole("alert");
    expect(notice).toHaveAttribute("data-feedback-outcome", "create-failed");
    expect(screen.getByTestId("participation-add")).toBeEnabled();
  });

  it.each([
    {
      error: new ORPCError("BAD_REQUEST", {
        message:
          "This identity already participates in this Project. Request a duplicate check.",
      }),
      outcome: "create-failed",
    },
    {
      error: new ORPCError("FORBIDDEN", {
        data: { reason: "PARTICIPATION_DUPLICATE" },
      }),
      outcome: "access-denied",
    },
    {
      error: new ORPCError("UNKNOWN", {
        data: { reason: "PARTICIPATION_DUPLICATE" },
      }),
      outcome: "create-failed",
    },
  ])(
    "does not activate duplicate recovery for legacy prose or wrong code/reason",
    async ({ error, outcome }) => {
      mocks.create.mockRejectedValue(error);
      const user = userEvent.setup();
      await renderCoordination();
      await selectRegisteredUser(user, "user-existing");
      await user.click(screen.getByTestId("participation-add"));
      const notice = await screen.findByRole("alert");
      expect(notice).toHaveAttribute("data-feedback-outcome", outcome);
      expect(screen.getByTestId("participation-add")).toBeEnabled();
    },
  );

  it("shows non-editable Claim feedback for a validated registration reopening denial", async () => {
    const user = userEvent.setup();
    await renderCoordination();
    await user.click(screen.getByTestId("participation-tab-invitations"));
    const closeButton = within(
      screen.getByTestId("registration-link-link-1"),
    ).getByTestId("close-registration-link");
    mocks.list.mockResolvedValue({
      projectName: "Own Project",
      organizationNames: { host: "Host Org", partner: "Partner Org" },
      participations: [],
      invitations: [],
      registrationLinks: [{ id: "link-1", enabled: false }],
      entryContext: {
        userId: "user-1",
        partnerOrganizationId: "partner-1",
        hostOrganizationId: "host-1",
        assignedCoordinator: false,
      },
    });
    mocks.setRegistrationLinkOpen.mockResolvedValueOnce({ open: false });
    await user.click(closeButton);
    mocks.setRegistrationLinkOpen.mockRejectedValueOnce(
      new ORPCError("CONFLICT", {
        message: "hostile remote text",
        data: { reason: "REGISTRATION_CLAIM_LOCKED" },
      }),
    );
    await user.click(
      await within(screen.getByTestId("registration-link-link-1")).findByTestId(
        "reopen-registration-link",
      ),
    );
    expect(await screen.findByRole("alert")).toHaveAttribute(
      "data-entry-outcome",
      "reopen-refused",
    );
    expect(screen.getByTestId("registration-link-link-1")).toHaveAttribute(
      "data-link-open",
      "false",
    );
    expect(
      within(screen.getByTestId("registration-link-link-1")).getByTestId(
        "reopen-registration-link",
      ),
    ).toBeEnabled();
  });

  it("retains the Participation for a validated Journey/Cost Allocation removal refusal", async () => {
    mocks.remove.mockRejectedValueOnce(
      new ORPCError("BAD_REQUEST", {
        message: "private SQL",
        data: { reason: "PARTICIPATION_JOURNEY_OR_COST_REFERENCED" },
      }),
    );
    const user = userEvent.setup();
    await renderCoordination();
    await user.click(screen.getByTestId("remove-participation-person-1"));
    await user.click(
      within(screen.getByRole("dialog")).getByTestId("confirm-dialog-execute"),
    );
    expect(await screen.findByRole("alert")).toHaveAttribute(
      "data-feedback-outcome",
      "remove-refused",
    );
    expect(screen.getByTestId("joined-participant-person-1")).toBeInTheDocument();
    expect(mocks.remove).toHaveBeenCalledWith({
      partnershipId: "own-partnership",
      id: "person-1",
    });
  });

  it("shows access denied when the server forbids a Partner-side write", async () => {
    mocks.create.mockRejectedValue(
      new ORPCError("FORBIDDEN", { message: "private role details" }),
    );
    const user = userEvent.setup();
    await renderCoordination();
    await selectRegisteredUser(user, "host-user");
    await user.click(screen.getByTestId("participation-add"));
    const notice = await screen.findByRole("alert");
    expect(notice).toHaveAttribute("data-feedback-outcome", "access-denied");
    expect(screen.getByTestId("participation-add")).toBeEnabled();
  });

  it("issues email invitations and distinguishes already-issued from delivery failure", async () => {
    mocks.issueInvitation.mockResolvedValue({
      invitationId: "invite-1",
      delivery: "already-issued",
    });
    const user = userEvent.setup();
    await renderCoordination();
    await user.click(await screen.findByTestId("invite-person-email"));
    await user.type(
      screen.getByTestId("participant-invitation-email"),
      "new@example.org",
    );
    await user.click(screen.getByTestId("send-participant-invitation"));
    await waitFor(() =>
      expect(mocks.issueInvitation).toHaveBeenCalledWith({
        partnershipId: "own-partnership",
        email: "new@example.org",
      }),
    );
    expect(await screen.findByRole("alert")).toHaveAttribute(
      "data-invitation-delivery",
      "already-issued",
    );
    await user.keyboard("{Escape}");
    await user.click(screen.getByTestId("participation-tab-invitations"));
    await user.click(
      within(screen.getByTestId("participant-invitation-invite-1")).getByTestId(
        "reissue-participant-invitation",
      ),
    );
    await waitFor(() =>
      expect(mocks.reissueInvitation).toHaveBeenCalledWith({
        partnershipId: "own-partnership",
        email: "pending@example.org",
      }),
    );
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveAttribute(
        "data-reissue-delivery",
        "failed",
      ),
    );
  });

  it("shows a new secret URL only on creation and closes listed entry points", async () => {
    const user = userEvent.setup();
    await renderCoordination();
    await user.click(screen.getByTestId("participation-tab-invitations"));
    await user.click(screen.getByTestId("create-registration-link"));
    expect(mocks.createRegistrationLink).toHaveBeenCalledWith({
      partnershipId: "own-partnership",
    });
    expect(
      ((await screen.findByTestId("new-registration-link")) as HTMLInputElement)
        .value,
    ).toContain("/participant-links/new-link?secret=one-time-secret");
    await user.click(screen.getByTestId("close-participant-invitation-invite-1"));
    await waitFor(() =>
      expect(mocks.setInvitationOpen).toHaveBeenCalledWith({
        invitationId: "invite-1",
        open: false,
      }),
    );
    await user.click(
      within(screen.getByTestId("registration-link-link-1")).getByTestId(
        "close-registration-link",
      ),
    );
    await waitFor(() =>
      expect(mocks.setRegistrationLinkOpen).toHaveBeenCalledWith({
        id: "link-1",
        open: false,
      }),
    );
  });

  it("keeps the previous link URL when creation fails", async () => {
    const user = userEvent.setup();
    await renderCoordination();
    await user.click(screen.getByTestId("participation-tab-invitations"));
    await user.click(screen.getByTestId("create-registration-link"));
    expect(
      ((await screen.findByTestId("new-registration-link")) as HTMLInputElement)
        .value,
    ).toContain("/participant-links/new-link?secret=one-time-secret");
    mocks.createRegistrationLink.mockRejectedValueOnce(
      new ORPCError("FORBIDDEN"),
    );
    await user.click(screen.getByTestId("create-registration-link"));
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveAttribute(
        "data-link-creation-status",
        "error",
      ),
    );
    expect(
      (screen.getByTestId("new-registration-link") as HTMLInputElement).value,
    ).toContain("/participant-links/new-link?secret=one-time-secret");
  });

  it("links each Participant to its details page instead of editing inline", async () => {
    await renderCoordination();
    expect(
      screen.getByTestId("participant-details-person-1").getAttribute("href"),
    ).toBe("/en-GB/partnerships/own-partnership/participations/person-1");
    // ADR-0016: editing lives on the details page, never in a list row.
    expect(screen.queryByTestId("participant-country-person-1")).toBeNull();
    expect(screen.queryByTestId("save-participant-country-person-1")).toBeNull();
    expect(screen.getByTestId("remove-participation-person-1")).toBeTruthy();
  });

  it("retains Partner mutation controls when the shared scope gate permits", async () => {
    await renderCoordination();
    expect(screen.getByTestId("add-registered-person")).toBeEnabled();
    expect(screen.getByTestId("remove-participation-person-1")).toBeEnabled();
    await userEvent.click(screen.getByTestId("participation-tab-duplicates"));
    const tasks = await screen.findByTestId("review-tasks");
    const openRow = tasks.querySelector('li[data-task-status="open"]');
    expect(openRow).not.toBeNull();
    expect(
      await within(openRow as HTMLElement).findByTestId("review-task-assign"),
    ).toBeTruthy();
    const assignedRow = tasks.querySelector('li[data-task-status="assigned"]');
    expect(assignedRow).not.toBeNull();
    expect(
      within(assignedRow as HTMLElement).getByTestId("review-task-resolve"),
    ).toBeTruthy();
  });

  it("shows translated invitation and duplicate statuses and decisions", async () => {
    await renderCoordination("de");
    await userEvent.click(screen.getByTestId("participation-tab-invitations"));
    expect(screen.getByTestId("participant-invitation-invite-1")).toHaveAttribute(
      "data-invitation-status",
      "pending",
    );
    expect(
      within(screen.getByTestId("participant-invitation-invite-1")).getByRole(
        "status",
        { name: deMessages.participations.invitations.statuses.pending },
      ),
    ).toBeVisible();
    await userEvent.click(screen.getByTestId("participation-tab-duplicates"));
    const tasks = await screen.findByTestId("review-tasks");
    expect(tasks.querySelector('li[data-task-status="open"]')).toBeVisible();
    expect(tasks.querySelector('li[data-task-status="assigned"]')).toBeVisible();
    expect(
      within(tasks).getByRole("option", {
        name: deMessages.participations.review.decisions.same_person,
      }),
    ).toBeVisible();
    expect(
      within(tasks).getByRole("option", {
        name: deMessages.participations.review.decisions.distinct_persons,
      }),
    ).toBeVisible();
  });

  it("renders known invitation statuses and hides unknown raw values", () => {
    render(
      <ParticipantInvitations
        data={{
          invitations: ["pending", "accepted", "revoked", "unexpected"].map(
            (status) => ({
              invitationId: status,
              email: `${status}@example.org`,
              status,
            }),
          ),
        }}
        entryAccess={{ permitted: false }}
        reissueInvitation={{ isPending: false, mutate: vi.fn() }}
        closeInvitation={{ isPending: false, mutate: vi.fn() }}
        entryDenial={undefined}
      />,
      { locale: "de" },
    );
    expect(screen.getByTestId("participant-invitation-pending")).toHaveAttribute(
      "data-invitation-status",
      "pending",
    );
    expect(screen.getByTestId("participant-invitation-accepted")).toHaveAttribute(
      "data-invitation-status",
      "accepted",
    );
    expect(screen.getByTestId("participant-invitation-revoked")).toHaveAttribute(
      "data-invitation-status",
      "revoked",
    );
    expect(
      screen.getByTestId("participant-invitation-unexpected"),
    ).toHaveAttribute("data-invitation-status", "unexpected");
    for (const [id, label] of Object.entries({
      pending: deMessages.participations.invitations.statuses.pending,
      accepted: deMessages.participations.invitations.statuses.accepted,
      revoked: deMessages.participations.invitations.statuses.revoked,
      unexpected: deMessages.participations.invitations.statuses.unknown,
    })) {
      expect(
        within(screen.getByTestId(`participant-invitation-${id}`)).getByRole(
          "status",
          { name: label },
        ),
      ).toBeVisible();
    }
  });

  it.each([
    ...[
      ORGANIZATION_ROLES.OrganizationOwner,
      ORGANIZATION_ROLES.OrganizationAdmin,
      ORGANIZATION_ROLES.ProjectCoordinator,
    ].map((role) => ({ role, organization: "host-1", denial: "HOSTING_SIDE" })),
    {
      role: ORGANIZATION_ROLES.ProjectCoordinator,
      organization: "partner-1",
      denial: "ASSIGNMENT_MISSING",
    },
  ])(
    "hides Partner mutations while retaining read-only navigation for $role ($denial)",
    async ({ role, organization, denial }) => {
      browserSession.activeOrganizationId = organization;
      browserSession.role = role;
      const data = await mocks.list();
      mocks.list.mockResolvedValue({
        ...data,
        participations: [
          ...data.participations,
          ...Array.from({ length: 6 }, (_, index) => ({
            ...data.participations[0],
            id: `other-${index}`,
            displayName: `Other person ${index}`,
          })),
        ],
        registrationLinks: [
          ...data.registrationLinks,
          { id: "closed-link", enabled: false },
        ],
      });
      await renderCoordination();
      expect(screen.getByTestId("project-participations-body")).toHaveAttribute(
        "data-entry-denial",
        denial,
      );
      expect(
        screen.queryByTestId("add-registered-person"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("remove-participation-person-1"),
      ).not.toBeInTheDocument();
      expect(screen.getByTestId("participant-details-person-1")).toBeVisible();
      expect(screen.getByTestId("joined-participant-agreement")).toBeDisabled();
      expect(
        within(screen.getByTestId("agreement-progress-unavailable")).queryByRole(
          "button",
        ),
      ).not.toBeInTheDocument();
      await userEvent.type(
        screen.getByTestId("joined-participant-search"),
        "Own Person",
      );
      expect(screen.getByTestId("joined-participant-person-1")).toBeVisible();
      expect(
        screen.queryByTestId("joined-participant-other-0"),
      ).not.toBeInTheDocument();
      await userEvent.click(screen.getByTestId("participation-tab-invitations"));
      expect(
        screen.getByTestId("participant-invitation-invite-1"),
      ).toHaveAttribute("data-invitation-status", "pending");
      expect(screen.getByTestId("registration-link-link-1")).toHaveAttribute(
        "data-link-open",
        "true",
      );
      expect(screen.getByTestId("registration-link-closed-link")).toHaveAttribute(
        "data-link-open",
        "false",
      );
      for (const id of [
        "create-registration-link",
        "reissue-participant-invitation",
        "close-participant-invitation-invite-1",
        "close-registration-link",
        "reopen-registration-link",
      ])
        expect(screen.queryByTestId(id)).not.toBeInTheDocument();
      await userEvent.click(screen.getByTestId("participation-tab-organizers"));
      expect(screen.getByTestId("group-organizer-unavailable")).toBeVisible();
      for (const id of [
        "group-organizer-select",
        "assign-group-organizer",
        "revoke-group-organizer",
      ])
        expect(screen.queryByTestId(id)).not.toBeInTheDocument();
      await userEvent.click(screen.getByTestId("participation-tab-duplicates"));
      const reviews = await screen.findByTestId("review-tasks");
      await waitFor(() =>
        expect(within(reviews).getAllByRole("listitem")).toHaveLength(2),
      );
      expect(
        reviews.querySelectorAll(
          '[data-task-status="open"][data-task-decision="none"]',
        ),
      ).toHaveLength(1);
      expect(
        reviews.querySelectorAll(
          '[data-task-status="assigned"][data-task-decision="none"]',
        ),
      ).toHaveLength(1);
      const goneRow = reviews.querySelector(
        'li[data-task-status="open"][data-task-decision="none"]',
      );
      expect(goneRow).not.toBeNull();
      expect(
        within(goneRow as HTMLElement).queryByTestId("review-task-assign"),
      ).toBeNull();
      const doneRow = reviews.querySelector(
        'li[data-task-status="assigned"][data-task-decision="none"]',
      );
      expect(doneRow).not.toBeNull();
      expect(
        within(doneRow as HTMLElement).queryByTestId("review-task-resolve"),
      ).toBeNull();
      expect(within(doneRow as HTMLElement).queryByRole("combobox")).toBeNull();
      expect(mocks.create).not.toHaveBeenCalled();
      expect(mocks.remove).not.toHaveBeenCalled();
    },
  );

  it("fails closed when the scope report or the active Organization is missing", async () => {
    mocks.list.mockResolvedValue({
      projectName: "Own Project",
      organizationNames: { host: "Host Org", partner: "Partner Org" },
      participations: [],
      invitations: [
        { invitationId: "invite-1", email: "p@example.org", status: "pending" },
      ],
      registrationLinks: [],
    });
    await renderCoordination();
    const participantsTab = screen.getByTestId(
      "participation-tab-participations",
    );
    const organizersTab = screen.getByTestId("participation-tab-organizers");
    const badge = organizersTab.querySelector('[data-slot="badge"]');
    expect(participantsTab.querySelector('[data-count="0"]')).toBeVisible();
    expect(badge?.closest('[aria-hidden="true"]')).toBeInTheDocument();
    expect(badge).not.toHaveAttribute("data-count");
    await userEvent.click(screen.getByTestId("participation-tab-invitations"));
    expect(screen.getByTestId("participant-invitation-invite-1")).toHaveAttribute(
      "data-invitation-status",
      "pending",
    );
    expect(screen.getByTestId("project-participations-body")).toHaveAttribute(
      "data-entry-denial",
    );
    expect(
      within(screen.getByTestId("participant-invitation-invite-1")).queryByTestId(
        "reissue-participant-invitation",
      ),
    ).toBeNull();
    mocks.list.mockResolvedValue({
      projectName: "Own Project",
      organizationNames: { host: "Host Org", partner: "Partner Org" },
      participations: [],
      invitations: [
        { invitationId: "invite-2", email: "q@example.org", status: "pending" },
      ],
      registrationLinks: [],
      entryContext: {
        userId: "user-1",
        partnerOrganizationId: "partner-1",
        hostOrganizationId: "host-1",
        assignedCoordinator: false,
      },
    });
    browserSession.activeOrganizationId = null;
    await renderCoordination();
    await userEvent.click(
      screen.getAllByTestId("participation-tab-invitations").at(-1)!,
    );
    expect(
      screen.getAllByTestId("project-participations-body").at(-1),
    ).toHaveAttribute("data-entry-denial", "MISSING_ACTIVE_ORGANIZATION");
    expect(
      within(screen.getByTestId("participant-invitation-invite-2")).queryByTestId(
        "reissue-participant-invitation",
      ),
    ).toBeNull();
  });
});
