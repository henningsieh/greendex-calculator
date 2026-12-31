import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import type { Hosted } from "@/features/participations/components/spa/workspace-data";

import { Partners } from "./project-partners";
import { renderPartnershipTest } from "./render-partnership-test";

const rpc = vi.hoisted(() => ({
  projects: {
    get: vi.fn(),
    listPartner: vi.fn(),
    listHosted: vi.fn(),
    scopes: vi.fn(),
  },
  duplicateReviews: { list: vi.fn() },
  participations: { listHostedReport: vi.fn() },
  organizations: { listOptions: vi.fn() },
  projectPartnerships: {
    listSetupLinks: vi.fn(),
    assign: vi.fn(),
    createSetupLink: vi.fn(),
  },
}));

vi.mock("@/lib/orpc/orpc", async () => {
  const { createTanstackQueryUtils } = await import("@orpc/tanstack-query");
  return { orpc: rpc, orpcQuery: createTanstackQueryUtils(rpc) };
});
vi.mock("@/lib/i18n/routing", () => ({
  useRouter: () => ({}),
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

function disclosurePanel(toggle: HTMLElement) {
  const id = toggle.getAttribute("aria-controls");
  const panel = id && document.getElementById(id);
  if (!panel) throw new Error("The disclosure has no open panel");
  return within(panel);
}

it("binds assignment and invitation to the Hosted Project in Manage", async () => {
  const project: Hosted = {
    id: "managed-project",
    name: "Managed Project",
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
    partnerOrganizations: [
      {
        id: "assignment",
        organizationId: "partner",
        organizationName: "Assigned Partner",
        assignedAt: new Date("2026-03-03"),
        updatedAt: new Date("2026-03-03"),
        claimStatus: "paid",
      },
    ],
  };
  const recipient = "partner@example.invalid";
  rpc.organizations.listOptions.mockResolvedValue([
    { id: "host", name: "Hosting Organization" },
    { id: "partner", name: "Assigned Partner" },
    { id: "new", name: "New Organization" },
  ]);
  rpc.projectPartnerships.listSetupLinks.mockResolvedValue([]);
  rpc.projectPartnerships.createSetupLink.mockResolvedValue({
    id: "managed-link",
    secret: "fresh-fixture",
    expiresAt: new Date("2027-04-04"),
  });
  const user = userEvent.setup();
  renderPartnershipTest(<Partners project={project} />);

  const assign = screen.getByTestId("assign-partner");
  await user.click(assign);
  await user.click(await disclosurePanel(assign).findByRole("button"));
  expect(rpc.projectPartnerships.assign).toHaveBeenCalledExactlyOnceWith({
    projectId: project.id,
    organizationId: "new",
  });

  const invite = screen.getByTestId("setup-links");
  await user.click(invite);
  const invitePanel = disclosurePanel(invite);
  await user.type(invitePanel.getByRole("textbox"), recipient);
  await user.click(invitePanel.getByRole("button"));
  expect(rpc.projectPartnerships.createSetupLink).toHaveBeenCalledExactlyOnceWith(
    {
      projectId: project.id,
      recipientEmail: recipient,
    },
  );
});
