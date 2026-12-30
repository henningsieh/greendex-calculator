import { ORPCError } from "@orpc/client";
import { QueryObserver } from "@tanstack/react-query";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createAgent } from "@ui-sdk/react/agent";
import type { ComponentProps } from "react";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";

import { organizationSwitchKey } from "@/features/organizations/organization-switch";
import {
  workspacePolicy,
  type Hosted,
} from "@/features/participations/components/spa/workspace-data";
import { orpcQuery } from "@/lib/orpc/orpc";
import type { Outputs } from "@/lib/orpc/router";

import { PartnerActions } from "./partner-actions";
import { PartnerPanelFrame } from "./partner-panel-frame";
import { PartnerProfile } from "./partner-profile";
import { renderPartnershipTest } from "./render-partnership-test";

const rpc = vi.hoisted(() => ({
  projects: {
    listHostedOptions: vi.fn(),
    get: vi.fn(),
    listPartner: vi.fn(),
    listHosted: vi.fn(),
    scopes: vi.fn(),
  },
  duplicateReviews: { list: vi.fn() },
  participations: { listHostedReport: vi.fn() },
  organizations: { listOptions: vi.fn() },
  projectPartnerships: {
    list: vi.fn(),
    listSetupLinks: vi.fn(),
    assign: vi.fn(),
    remove: vi.fn(),
    createSetupLink: vi.fn(),
    disableSetupLink: vi.fn(),
  },
}));
const replace = vi.hoisted(() => vi.fn());
const removalAllowed = vi.hoisted(() => ({ value: true }));

vi.mock("@/lib/auth-client", async (original) => {
  const { authClient } = await original<typeof import("@/lib/auth-client")>();
  const { checkRolePermission } = authClient.organization;
  return {
    authClient: {
      organization: {
        checkRolePermission: (input: Parameters<typeof checkRolePermission>[0]) =>
          (removalAllowed.value ||
            !input.permissions.projectPartnership?.includes("delete")) &&
          checkRolePermission(input),
      },
    },
  };
});
vi.mock("@/lib/orpc/orpc", async () => {
  const { createTanstackQueryUtils } = await import("@orpc/tanstack-query");
  return { orpc: rpc, orpcQuery: createTanstackQueryUtils(rpc) };
});
vi.mock("@/lib/i18n/routing", () => ({
  Link: (props: ComponentProps<"a">) => <a {...props} />,
  useRouter: () => ({ replace }),
}));
vi.mock("@/features/organizations/organization-switch", async (original) => ({
  ...(await original<
    typeof import("@/features/organizations/organization-switch")
  >()),
  useReadyOrganizationContext: () => ({
    organizationId: "host",
    role: "owner",
    userId: "user",
  }),
}));

const recipient = "partner@example.invalid";
const expiresAt = new Date("2027-04-04");
const openInvitation: Outputs["projectPartnerships"]["listSetupLinks"][number] = {
  id: "invitation",
  projectId: "first",
  projectName: "First Project",
  costTrackerArchived: false,
  recipientEmail: recipient,
  enabled: true,
  expired: false,
  expiresAt,
  consumedAt: null,
};
type Assignments = Outputs["projectPartnerships"]["list"];

const assigned: Assignments[number] = {
  id: "assignment",
  projectId: "first",
  projectName: "First Project",
  costTrackerArchived: false,
  organizationId: "partner",
  organizationName: "Assigned Partner",
  assignedAt: new Date("2026-03-03"),
  updatedAt: new Date("2026-03-03"),
  organizationCountry: "DE",
  projectStatus: "ready",
};

beforeAll(() => {
  if ("getAnimations" in Element.prototype) return;
  Object.defineProperty(Element.prototype, "getAnimations", {
    configurable: true,
    value: () => [],
  });
  return () => {
    Reflect.deleteProperty(Element.prototype, "getAnimations");
  };
});

beforeEach(() => {
  vi.resetAllMocks();
  removalAllowed.value = true;
  rpc.projects.listHostedOptions.mockResolvedValue([
    { id: "first", name: "First Project" },
    { id: "second", name: "Second Project" },
  ]);
  rpc.organizations.listOptions.mockResolvedValue([
    { id: "host", name: "Hosting Organization" },
    { id: "partner", name: "Assigned Partner" },
    { id: "new", name: "New Organization" },
  ]);
  rpc.projectPartnerships.list.mockResolvedValue([assigned]);
  rpc.projectPartnerships.listSetupLinks.mockResolvedValue([openInvitation]);
});

type Selection = Partial<Parameters<typeof PartnerActions>[0]> & {
  activeOrganizationId?: string;
  showProfile?: boolean;
};

function setup(initial: Selection = {}) {
  const onDismiss = vi.fn();
  const panel = ({
    activeOrganizationId = "host",
    showProfile,
    ...props
  }: Selection) =>
    props.partnerId ? (
      <>
        {showProfile && <PartnerProfile partnerId={props.partnerId} />}
        <PartnerPanelFrame
          activeOrganizationId={activeOrganizationId}
          partnerId={props.partnerId}
        />
      </>
    ) : (
      <PartnerActions
        partnerId={null}
        invitationId={null}
        onDismiss={onDismiss}
        {...props}
      />
    );
  const { client, rerender } = renderPartnershipTest(panel(initial));
  return {
    client,
    onDismiss,
    select: (props: typeof initial) => rerender(panel(props)),
    user: userEvent.setup(),
  };
}

async function startInvitation(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByTestId("partners-invite-toggle"));
  await user.click(await screen.findByTestId("invite-project"));
  await user.click(await screen.findByTestId("invite-project-first"));
  await user.type(screen.getByTestId("invite-email"), recipient);
  await user.click(screen.getByTestId("invite-submit"));
}

async function confirmRemoval(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByTestId("remove-partner-first"));
  await user.click(await screen.findByTestId("confirm-dialog-execute"));
}

function disclosurePanel(toggle: HTMLElement) {
  const id = toggle.getAttribute("aria-controls");
  const panel = id && document.getElementById(id);
  if (!panel) throw new Error("The disclosure has no open panel");
  return within(panel);
}

it("shows only the fresh link without putting the secret in a query or mutation", async () => {
  const secret = "fresh-secret-fixture";
  rpc.projectPartnerships.createSetupLink.mockResolvedValue({
    id: "new-link",
    secret,
    expiresAt,
  });
  const { client, user } = setup();
  expect(screen.queryByTestId("invite-email")).not.toBeInTheDocument();
  await startInvitation(user);
  const fresh = await screen.findByTestId("fresh-invitation");
  expect(within(fresh).getByRole("textbox")).toHaveProperty(
    "value",
    expect.stringContaining(secret),
  );
  expect(
    JSON.stringify(
      client
        .getMutationCache()
        .getAll()
        .map(({ state }) => state),
    ),
  ).not.toContain(secret);
  expect(
    JSON.stringify(
      client
        .getQueryCache()
        .getAll()
        .map(({ state }) => state),
    ),
  ).not.toContain(secret);

  await user.click(screen.getByTestId("partners-invite-toggle"));
  expect(screen.queryByTestId("fresh-invitation")).not.toBeInTheDocument();
  await user.click(screen.getByTestId("partners-invite-toggle"));
  expect(screen.queryByTestId("fresh-invitation")).not.toBeInTheDocument();
});

it("keeps the invitation open during submission so the creator can copy the link", async () => {
  const pending = Promise.withResolvers<{
    id: string;
    secret: string;
    expiresAt: Date;
  }>();
  rpc.projectPartnerships.createSetupLink.mockReturnValue(pending.promise);
  const { user } = setup();
  await startInvitation(user);
  expect(screen.getByTestId("invite-submit")).toHaveAttribute(
    "aria-busy",
    "true",
  );
  const toggle = screen.getByTestId("partners-invite-toggle");
  await user.click(toggle);
  expect(toggle).toHaveAttribute("aria-expanded", "true");
  await user.keyboard("{Enter}");
  expect(toggle).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByTestId("invite-submit")).toBeDisabled();
  await act(async () =>
    pending.resolve({ id: "new-link", secret: "fresh-fixture", expiresAt }),
  );
  expect(await screen.findByTestId("fresh-invitation")).toBeVisible();
  await user.click(toggle);
  expect(screen.queryByTestId("fresh-invitation")).not.toBeInTheDocument();
});

it("finds an Organization outside the network beyond the first page with one character", async () => {
  rpc.organizations.listOptions.mockResolvedValue([
    { id: "partner", name: "Assigned Partner" },
    ...Array.from({ length: 10 }, (_, index) => ({
      id: `option-${index}`,
      name: `Option ${index}`,
    })),
    { id: "new", name: "Zebra Organization" },
  ]);
  const project: Hosted = {
    id: assigned.projectId,
    name: assigned.projectName,
    relationship: "hosted",
    status: "ready",
    archived: false,
    startDate: new Date("2026-03-03"),
    endDate: new Date("2026-03-04"),
    location: "Berlin",
    country: "DE",
    participantCount: 0,
    daysLeft: 1,
    canArchive: true,
    canReopen: false,
    partnerOrganizations: [{ ...assigned, claimStatus: "paid" }],
  };
  const added = {
    ...assigned,
    id: "new-assignment",
    organizationId: "new",
    organizationName: "Zebra Organization",
  };
  const refreshedProject: Hosted = {
    ...project,
    partnerOrganizations: [
      ...project.partnerOrganizations,
      { ...added, claimStatus: null },
    ],
  };
  rpc.projects.get.mockResolvedValue(project);
  rpc.projectPartnerships.assign.mockImplementationOnce(async () => {
    rpc.projectPartnerships.list.mockResolvedValue([assigned, added]);
    rpc.projects.get.mockResolvedValue(refreshedProject);
    return added;
  });
  const { client, user } = setup();
  const projectQuery = new QueryObserver(
    client,
    orpcQuery.projects.get.queryOptions({
      input: { projectId: project.id },
      ...workspacePolicy,
    }),
  );
  const unsubscribe = projectQuery.subscribe(() => {});
  try {
    await waitFor(() =>
      expect(projectQuery.getCurrentResult().data).toEqual(project),
    );
    await user.click(await screen.findByTestId("partners-assign-toggle"));
    await user.click(await screen.findByTestId("assign-project"));
    await user.click(await screen.findByTestId("assign-project-first"));
    await screen.findByTestId("assign-organization-option-9");
    expect(screen.queryByTestId("assign-organization-new")).toBeNull();
    expect(
      screen.queryByTestId("assign-organization-partner"),
    ).not.toBeInTheDocument();
    await user.type(screen.getByTestId("assign-search"), "z");
    await user.click(await screen.findByTestId("assign-organization-new"));
    expect(rpc.projectPartnerships.assign).toHaveBeenCalledWith({
      projectId: "first",
      organizationId: "new",
    });
    await waitFor(() => {
      expect(screen.queryByTestId("assign-organization-new")).toBeNull();
      expect(
        client.getQueryData(orpcQuery.projectPartnerships.list.queryKey()),
      ).toEqual([assigned, added]);
      expect(projectQuery.getCurrentResult().data).toEqual(refreshedProject);
    });
  } finally {
    unsubscribe();
  }
});

it("keeps the assignment draft after refusal and clears it on close", async () => {
  rpc.projectPartnerships.assign.mockRejectedValueOnce(new ORPCError("CONFLICT"));
  const { user } = setup();
  const toggle = await screen.findByTestId("partners-assign-toggle");
  await user.click(toggle);
  await user.click(await screen.findByTestId("assign-project"));
  await user.click(await screen.findByTestId("assign-project-first"));
  const search = await screen.findByTestId("assign-search");
  await user.type(search, "new");
  const assign = await screen.findByTestId("assign-organization-new");
  await user.click(assign);
  await waitFor(() => {
    expect(screen.getByTestId("spa-notification")).toHaveAttribute(
      "data-notification-type",
      "error",
    );
    expect(assign).toBeEnabled();
  });
  expect(search).toHaveValue("new");
  await user.click(assign);
  expect(rpc.projectPartnerships.assign).toHaveBeenNthCalledWith(2, {
    projectId: "first",
    organizationId: "new",
  });

  await user.click(toggle);
  await user.click(toggle);
  await screen.findByTestId("assign-project");
  expect(screen.queryByTestId("assign-search")).toBeNull();
  await user.click(screen.getByTestId("assign-project"));
  await user.click(await screen.findByTestId("assign-project-first"));
  expect(await screen.findByTestId("assign-search")).toHaveValue("");
});

it("retries failed options and reuses the recovered options on reopen", async () => {
  rpc.projects.listHostedOptions.mockRejectedValueOnce(new Error("offline"));
  rpc.organizations.listOptions.mockRejectedValueOnce(new Error("offline"));
  const { user } = setup();
  const toggle = await screen.findByTestId("partners-assign-toggle");
  await user.click(toggle);
  const panel = disclosurePanel(toggle);
  await user.click(within(await panel.findByRole("alert")).getByRole("button"));
  await user.click(await screen.findByTestId("assign-project"));
  await user.click(await screen.findByTestId("assign-project-first"));
  await user.click(within(await panel.findByRole("alert")).getByRole("button"));
  await screen.findByTestId("assign-organization-new");
  await user.click(toggle);
  await user.click(toggle);
  await user.click(await screen.findByTestId("assign-project"));
  await user.click(await screen.findByTestId("assign-project-first"));
  expect(await screen.findByTestId("assign-organization-new")).toBeVisible();
  expect(rpc.projects.listHostedOptions).toHaveBeenCalledTimes(2);
  expect(rpc.organizations.listOptions).toHaveBeenCalledTimes(2);
});

it("issues a link for the independent invitation Project only with a valid email", async () => {
  rpc.projectPartnerships.createSetupLink.mockResolvedValue({
    id: "new-link",
    secret: "fresh-fixture",
    expiresAt,
  });
  const { user } = setup();
  await user.click(await screen.findByTestId("partners-assign-toggle"));
  await user.click(await screen.findByTestId("assign-project"));
  await user.click(await screen.findByTestId("assign-project-first"));
  await user.click(await screen.findByTestId("partners-invite-toggle"));
  const email = await screen.findByTestId("invite-email");
  const submit = screen.getByTestId("invite-submit");
  await user.type(email, recipient);
  expect(email).toBeValid();
  expect(submit).toBeDisabled();
  await user.click(submit);
  await user.type(email, "{Enter}");
  expect(rpc.projectPartnerships.createSetupLink).not.toHaveBeenCalled();

  await user.click(await screen.findByTestId("invite-project"));
  await user.click(await screen.findByTestId("invite-project-second"));
  await user.clear(email);
  expect(submit).toBeDisabled();
  await user.type(email, "not-an-email");
  expect(email).toBeInvalid();
  await user.click(submit);
  expect(rpc.projectPartnerships.createSetupLink).not.toHaveBeenCalled();

  await user.clear(email);
  await user.type(email, recipient);
  await user.click(submit);
  expect(rpc.projectPartnerships.createSetupLink).toHaveBeenCalledExactlyOnceWith(
    {
      projectId: "second",
      recipientEmail: recipient,
    },
  );
  await screen.findByTestId("fresh-invitation");
  await user.click(screen.getByTestId("assign-project"));
  expect(await screen.findByTestId("assign-project-first")).toHaveAttribute(
    "aria-selected",
    "true",
  );
});

it("keeps a fresh URL selectable after the clipboard rejects it", async () => {
  rpc.projectPartnerships.createSetupLink.mockResolvedValue({
    id: "new-link",
    secret: "fresh-fixture",
    expiresAt,
  });
  const { user } = setup();
  const writeText = vi
    .spyOn(navigator.clipboard, "writeText")
    .mockRejectedValueOnce(new Error("denied"));
  try {
    await startInvitation(user);
    const fresh = within(await screen.findByTestId("fresh-invitation"));
    const link = fresh.getByRole<HTMLInputElement>("textbox");
    const url = new URL(link.value);
    expect(url.pathname).toBe("/setup-links/new-link");
    expect(url.searchParams.get("secret")).toBe("fresh-fixture");

    await user.click(fresh.getByRole("button"));
    expect(writeText).toHaveBeenCalledExactlyOnceWith(url.href);
    await waitFor(() =>
      expect(
        screen
          .getAllByTestId("spa-notification")
          .map((notification) =>
            notification.getAttribute("data-notification-type"),
          ),
      ).toContain("warning"),
    );
    await user.tab({ shift: true });
    expect(link).toHaveFocus();
    expect(link.readOnly).toBe(true);
    expect(
      link.value.slice(link.selectionStart ?? 0, link.selectionEnd ?? 0),
    ).toBe(url.href);

    await user.click(fresh.getByRole("button"));
    expect(await navigator.clipboard.readText()).toBe(url.href);
  } finally {
    writeText.mockRestore();
  }
});

it("locks the selected Partner and excludes Projects that already have that Partner", async () => {
  const { user } = setup({ partnerId: "partner" });
  await user.click(await screen.findByTestId("assign-project"));
  const nextProject = await screen.findByTestId("assign-project-second");
  expect(screen.queryByTestId("assign-project-first")).not.toBeInTheDocument();
  expect(screen.queryByTestId("assign-search")).not.toBeInTheDocument();
  await user.click(nextProject);
  await user.click(screen.getByTestId("assign-submit"));
  expect(rpc.projectPartnerships.assign).toHaveBeenCalledWith({
    projectId: "second",
    organizationId: "partner",
  });
});

it("keeps an assignment readable when removal permission is denied", async () => {
  removalAllowed.value = false;
  setup({ partnerId: "partner", showProfile: true });

  expect(await screen.findByTestId("partner-project-first")).toBeVisible();
  expect(await screen.findByTestId("assign-project")).toBeVisible();
  expect(screen.queryByTestId("remove-partner-first")).not.toBeInTheDocument();
  expect(rpc.projectPartnerships.remove).not.toHaveBeenCalled();
});

it("blocks another removal while the first write is pending", async () => {
  const other = { ...assigned, id: "another-assignment", projectId: "second" };
  const pending =
    Promise.withResolvers<Outputs["projectPartnerships"]["remove"]>();
  rpc.projectPartnerships.list.mockResolvedValue([assigned, other]);
  rpc.projectPartnerships.remove.mockReturnValue(pending.promise);
  const { user } = setup({ partnerId: "partner" });

  await confirmRemoval(user);
  const second = screen.getByTestId("remove-partner-second");
  await waitFor(() => {
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  expect(second).toHaveAttribute("aria-disabled", "true");
  await user.click(second);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(rpc.projectPartnerships.remove).toHaveBeenCalledExactlyOnceWith({
    id: assigned.id,
  });

  rpc.projectPartnerships.list.mockResolvedValue([other]);
  await act(async () => pending.resolve({ id: assigned.id, removed: true }));
  await waitFor(() => {
    expect(screen.queryByTestId("remove-partner-first")).not.toBeInTheDocument();
    expect(second).not.toHaveAttribute("aria-disabled", "true");
  });
});

it("withholds assignment actions on initial load failure and restores them on retry", async () => {
  rpc.projectPartnerships.list.mockRejectedValueOnce(new ORPCError("FORBIDDEN"));
  const { user } = setup({ partnerId: "partner" });

  const retry = await screen.findByRole("button");
  expect(screen.queryByTestId("assign-project")).not.toBeInTheDocument();
  expect(screen.queryByTestId("remove-partner-first")).not.toBeInTheDocument();
  expect(rpc.projectPartnerships.assign).not.toHaveBeenCalled();
  expect(rpc.projectPartnerships.remove).not.toHaveBeenCalled();

  await user.click(retry);
  expect(await screen.findByTestId("assign-project")).toBeVisible();
  expect(await screen.findByTestId("remove-partner-first")).toBeVisible();
  expect(retry).not.toBeInTheDocument();
});

it("keeps a refused removal available and returns to the inbox on successful last removal", async () => {
  rpc.projectPartnerships.remove.mockRejectedValueOnce(
    new ORPCError("CONFLICT", { data: { reason: "PARTNERSHIP_REFERENCED" } }),
  );
  rpc.projectPartnerships.remove.mockImplementationOnce(async () => {
    rpc.projectPartnerships.list.mockResolvedValue([]);
    return { id: "assignment" };
  });
  const { user } = setup({ partnerId: "partner" });
  await user.click(await screen.findByTestId("remove-partner-first"));
  await user.click(await screen.findByTestId("confirm-dialog-execute"));
  await waitFor(() => {
    expect(screen.getByTestId("spa-notification")).toHaveAttribute(
      "data-notification-type",
      "error",
    );
  });
  expect(replace).not.toHaveBeenCalled();
  await user.click(screen.getByTestId("remove-partner-first"));
  await user.click(await screen.findByTestId("confirm-dialog-execute"));
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/app/partners"));
});

it("returns to the inbox when a sibling refresh outlasts the successful assignment refresh", async () => {
  rpc.projectPartnerships.list.mockResolvedValueOnce([
    assigned,
    { ...assigned, id: "another-assignment", projectId: "second" },
  ]);
  const refresh = Promise.withResolvers<Assignments>();
  const links = Promise.withResolvers<(typeof openInvitation)[]>();
  rpc.projectPartnerships.list.mockReturnValue(refresh.promise);
  rpc.projectPartnerships.remove.mockResolvedValue({ id: assigned.id });
  const { client, user } = setup({ partnerId: "partner" });
  const observer = new QueryObserver(
    client,
    orpcQuery.projectPartnerships.listSetupLinks.queryOptions(),
  );
  const unsubscribe = observer.subscribe(() => {});
  try {
    await waitFor(() => expect(observer.getCurrentResult().isSuccess).toBe(true));
    rpc.projectPartnerships.listSetupLinks.mockReturnValue(links.promise);
    await confirmRemoval(user);
    await waitFor(() => {
      expect(rpc.projectPartnerships.listSetupLinks).toHaveBeenCalledTimes(2);
    });
    expect(replace).not.toHaveBeenCalled();

    await act(async () => refresh.resolve([]));
    await waitFor(() => {
      expect(
        screen.queryByTestId("remove-partner-first"),
      ).not.toBeInTheDocument();
    });
    expect(replace).not.toHaveBeenCalled();

    const now = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 60_000);
    try {
      await act(async () => links.resolve([openInvitation]));
      await waitFor(() => expect(replace).toHaveBeenCalledWith("/app/partners"));
    } finally {
      now.mockRestore();
    }
  } finally {
    links.resolve([openInvitation]);
    unsubscribe();
  }
});

it("focuses the record heading when refresh finds an assignment absent from the cached list", async () => {
  const refresh = Promise.withResolvers<Assignments>();
  rpc.projectPartnerships.list
    .mockResolvedValueOnce([assigned])
    .mockReturnValue(refresh.promise);
  rpc.projectPartnerships.remove.mockResolvedValue({ id: assigned.id });
  const { user } = setup({ partnerId: "partner" });
  await confirmRemoval(user);
  await waitFor(() => {
    expect(rpc.projectPartnerships.list).toHaveBeenCalledTimes(2);
  });
  expect(replace).not.toHaveBeenCalled();

  await act(async () =>
    refresh.resolve([{ ...assigned, id: "new-assignment", projectId: "second" }]),
  );
  expect(await screen.findByTestId("remove-partner-second")).toBeVisible();
  expect(screen.getByRole("heading", { level: 3 })).toHaveFocus();
  expect(replace).not.toHaveBeenCalled();
});

it.each<{ outcome: string; assignments: Assignments }>([
  { outcome: "last assignment was removed", assignments: [] },
  {
    outcome: "another assignment remains",
    assignments: [{ ...assigned, id: "another-assignment", projectId: "second" }],
  },
])("reconciles removal on Retry when $outcome", async ({ assignments }) => {
  rpc.projectPartnerships.list
    .mockResolvedValueOnce([assigned])
    .mockRejectedValueOnce(new Error("refresh failed"))
    .mockResolvedValue(assignments);
  rpc.projectPartnerships.remove.mockResolvedValue({ id: assigned.id });
  const { client, user } = setup({ partnerId: "partner" });
  await confirmRemoval(user);
  const retry = await waitFor(() => {
    const button = screen
      .getAllByRole("alert")
      .flatMap((element) => within(element).queryAllByRole("button"))[0];
    if (!button) throw new Error("Missing assignment retry button");
    return button;
  });
  expect(screen.queryByTestId("remove-partner-first")).not.toBeInTheDocument();
  expect(replace).not.toHaveBeenCalled();

  await user.click(retry);
  if (assignments.length) {
    expect(await screen.findByTestId("remove-partner-second")).toBeVisible();
    expect(screen.getByRole("heading", { level: 3 })).toHaveFocus();
    expect(replace).not.toHaveBeenCalled();
  } else {
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/app/partners"));
    await act(async () =>
      client.refetchQueries({
        queryKey: orpcQuery.projectPartnerships.list.queryKey(),
      }),
    );
    expect(replace).toHaveBeenCalledTimes(1);
  }
});

it.each<{ label: string; next: Selection }>([
  { label: "Partner", next: { partnerId: "other" } },
  {
    label: "active Organization",
    next: { partnerId: "partner", activeOrganizationId: "other-host" },
  },
])(
  "does not redirect the new $label when an old removal refresh completes",
  async ({ next }) => {
    const refresh = Promise.withResolvers<Assignments>();
    rpc.projectPartnerships.list
      .mockResolvedValueOnce([assigned])
      .mockReturnValue(refresh.promise);
    rpc.projectPartnerships.remove.mockResolvedValue({ id: assigned.id });
    const { select, user } = setup({ partnerId: "partner" });
    await confirmRemoval(user);
    await waitFor(() => {
      expect(rpc.projectPartnerships.list).toHaveBeenCalledTimes(2);
    });
    select(next);
    await act(async () => refresh.resolve([]));
    expect(replace).not.toHaveBeenCalled();
  },
);

it("shows the unavailable state without offering record actions", async () => {
  setup({ partnerId: "outside-network" });
  expect(await screen.findByTestId("partner-actions-unavailable")).toBeVisible();
  expect(screen.queryByTestId("assign-project")).not.toBeInTheDocument();
  expect(screen.queryByTestId("remove-partner-first")).not.toBeInTheDocument();
});

it("closes only the selected open invitation and does not dismiss a new selection on a stale response", async () => {
  const pending = Promise.withResolvers<{ disabled: true }>();
  rpc.projectPartnerships.disableSetupLink.mockReturnValue(pending.promise);
  const { onDismiss, select, user } = setup({ invitationId: "invitation" });
  expect(await screen.findByTestId("invitation-details")).toHaveAttribute(
    "data-status",
    "open",
  );
  await user.click(screen.getByTestId("close-invitation"));
  expect(rpc.projectPartnerships.disableSetupLink).toHaveBeenCalledWith({
    id: "invitation",
  });
  select({ partnerId: "partner" });
  await act(async () => pending.resolve({ disabled: true }));
  expect(onDismiss).not.toHaveBeenCalled();
  expect(await screen.findByTestId("remove-partner-first")).toBeInTheDocument();
});

it("offers no closure for an archived Project's open invitation", async () => {
  rpc.projectPartnerships.listSetupLinks.mockResolvedValue([
    { ...openInvitation, costTrackerArchived: true },
  ]);
  setup({ invitationId: "invitation" });
  expect(await screen.findByTestId("invitation-details")).toHaveAttribute(
    "data-status",
    "open",
  );
  expect(screen.queryByTestId("close-invitation")).not.toBeInTheDocument();
});

it("keeps an archived assignment in the record after removing its only active assignment", async () => {
  const archived = {
    ...assigned,
    id: "archive-assignment",
    projectId: "archive",
    projectName: "Archived Project",
    costTrackerArchived: true,
  };
  rpc.projectPartnerships.list.mockResolvedValue([assigned, archived]);
  rpc.projectPartnerships.remove.mockImplementationOnce(async () => {
    rpc.projectPartnerships.list.mockResolvedValue([archived]);
    return { id: assigned.id };
  });
  const { client, user } = setup({ partnerId: "partner" });
  const remove = await screen.findByTestId("remove-partner-first");
  expect(screen.queryByTestId("remove-partner-archive")).not.toBeInTheDocument();

  await user.click(remove);
  await user.click(await screen.findByTestId("confirm-dialog-cancel"));
  expect(remove).toHaveFocus();
  expect(rpc.projectPartnerships.remove).not.toHaveBeenCalled();
  await user.click(remove);
  await user.click(await screen.findByTestId("confirm-dialog-execute"));

  await waitFor(() => {
    expect(screen.queryByTestId("remove-partner-first")).not.toBeInTheDocument();
  });
  expect(replace).not.toHaveBeenCalled();
  expect(
    client.getQueryData(orpcQuery.projectPartnerships.list.queryKey()),
  ).toEqual([archived]);
});

it("refreshes the shared invitation list and dismisses the active details after closure", async () => {
  const sibling = { ...openInvitation, id: "sibling" };
  rpc.projectPartnerships.listSetupLinks.mockResolvedValue([
    openInvitation,
    sibling,
  ]);
  rpc.projectPartnerships.disableSetupLink.mockImplementationOnce(async () => {
    rpc.projectPartnerships.listSetupLinks.mockResolvedValue([
      { ...openInvitation, enabled: false },
      sibling,
    ]);
    return { disabled: true };
  });
  const { client, onDismiss, user } = setup({ invitationId: "invitation" });
  await user.click(await screen.findByTestId("close-invitation"));
  await waitFor(() => expect(onDismiss).toHaveBeenCalledTimes(1));
  expect(
    client.getQueryData(orpcQuery.projectPartnerships.listSetupLinks.queryKey()),
  ).toEqual([{ ...openInvitation, enabled: false }, sibling]);
  expect(await screen.findByTestId("invitation-details")).toHaveAttribute(
    "data-status",
    "closed",
  );
  expect(screen.queryByTestId("close-invitation")).not.toBeInTheDocument();
});

it("ignores an invitation result after an Organization switch begins", async () => {
  const request = Promise.withResolvers<{
    id: string;
    secret: string;
    expiresAt: Date;
  }>();
  rpc.projectPartnerships.createSetupLink.mockReturnValue(request.promise);
  const { client, user } = setup();
  await startInvitation(user);

  await act(async () => {
    await client
      .getMutationCache()
      .build(client, {
        mutationKey: organizationSwitchKey,
        mutationFn: async () => undefined,
      })
      .execute(undefined);
    request.resolve({
      id: "late-link",
      secret: "post-switch-fixture",
      expiresAt,
    });
  });

  expect(screen.queryByTestId("fresh-invitation")).not.toBeInTheDocument();
  expect(screen.queryByTestId("spa-notification")).not.toBeInTheDocument();
});

it("exposes the invitation form controls to an agent without exposing the fresh link", async () => {
  rpc.projectPartnerships.createSetupLink.mockResolvedValue({
    id: "new-link",
    secret: "agent-secret-fixture",
    expiresAt,
  });
  const { user } = setup();
  await startInvitation(user);
  await screen.findByTestId("fresh-invitation");
  const agent = createAgent();
  expect(JSON.stringify(agent.snapshot())).not.toContain("agent-secret-fixture");
});
