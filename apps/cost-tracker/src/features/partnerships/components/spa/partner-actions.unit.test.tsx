import { ORPCError } from "@orpc/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createAgent } from "@ui-sdk/react/agent";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";

import { renderWithMessages } from "@/__tests__/render-with-messages";
import { organizationSwitchKey } from "@/features/organizations/organization-switch";
import { ConfirmationProvider } from "@/features/shell/components/confirmation-provider";
import { SpaNotifications } from "@/features/shell/components/notifications";
import { orpcQuery } from "@/lib/orpc/orpc";
import type { Outputs } from "@/lib/orpc/router";

import { PartnerActions } from "./partner-actions";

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

vi.mock("@/lib/orpc/orpc", async () => {
  const { createTanstackQueryUtils } = await import("@orpc/tanstack-query");
  return { orpc: rpc, orpcQuery: createTanstackQueryUtils(rpc) };
});
vi.mock("@/lib/i18n/routing", () => ({ useRouter: () => ({ replace }) }));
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
const assigned = {
  id: "assignment",
  projectId: "first",
  projectName: "First Project",
  costTrackerArchived: false,
  organizationId: "partner",
  organizationName: "Assigned Partner",
  assignedAt: new Date("2026-03-03"),
  updatedAt: new Date("2026-03-03"),
  organizationCountry: "DE",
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

function setup(initial: Partial<Parameters<typeof PartnerActions>[0]> = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const onDismiss = vi.fn();
  const panel = (props: typeof initial) => (
    <QueryClientProvider client={client}>
      <SpaNotifications>
        <ConfirmationProvider>
          <PartnerActions
            partnerId={null}
            invitationId={null}
            onDismiss={onDismiss}
            {...props}
          />
        </ConfirmationProvider>
      </SpaNotifications>
    </QueryClientProvider>
  );
  const { rerender } = renderWithMessages(panel(initial));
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

it("cannot resubmit a pending invitation after reopening and never shows the old response", async () => {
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
  await user.click(screen.getByTestId("partners-invite-toggle"));
  await user.click(screen.getByTestId("partners-invite-toggle"));
  expect(await screen.findByTestId("invite-submit")).toHaveAttribute(
    "aria-busy",
    "true",
  );
  await act(async () =>
    pending.resolve({ id: "stale-link", secret: "stale-fixture", expiresAt }),
  );
  expect(screen.queryByTestId("fresh-invitation")).not.toBeInTheDocument();
});

it("can assign an Organization outside the network without choosing an existing Partner", async () => {
  const { user } = setup();
  await user.click(await screen.findByTestId("partners-assign-toggle"));
  await user.click(await screen.findByTestId("assign-project"));
  await user.click(await screen.findByTestId("assign-project-first"));
  await user.type(await screen.findByTestId("assign-search"), "New");
  expect(
    screen.queryByTestId("assign-organization-partner"),
  ).not.toBeInTheDocument();
  await user.click(await screen.findByTestId("assign-organization-new"));
  expect(rpc.projectPartnerships.assign).toHaveBeenCalledWith({
    projectId: "first",
    organizationId: "new",
  });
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
