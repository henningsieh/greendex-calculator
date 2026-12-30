import { act, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, expect, it, vi } from "vitest";

import { renderWithMessages } from "@/__tests__/render-with-messages";
import type { ClaimStatus } from "@/features/claims/types";
import { ProjectDetail } from "@/features/projects/components/spa/project-detail";
import { readBrowserPreference } from "@/lib/ui-preferences/browser";
import { shellPanelPreference } from "@/lib/ui-preferences/definitions";

const useProject = vi.hoisted(() => vi.fn());
vi.mock("@/features/participations/components/spa/workspace-data", () => ({
  useProject,
  useReport: () => ({}),
  useRoster: () => ({}),
}));
vi.mock("./project-header", () => ({ ProjectHeader: () => null }));
vi.mock("@/lib/i18n/routing", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => (
    <a {...props}>{children}</a>
  ),
}));

const projectsPanel = shellPanelPreference("projects");
const claimsPanel = shellPanelPreference("claim-reviews");

afterEach(() => {
  document.cookie = `${projectsPanel.name}=; Path=/; Max-Age=0`;
  document.cookie = `${claimsPanel.name}=; Path=/; Max-Age=0`;
});

function partnership(claimStatus: ClaimStatus | null, index: number) {
  return {
    id: `partnership-${index}`,
    organizationId: `organization-${index}`,
    organizationName: `Partner ${index}`,
    assignedAt: new Date("2026-01-01"),
    updatedAt: new Date("2026-01-01"),
    claimStatus,
  };
}

async function renderDetail() {
  await act(async () => {
    renderWithMessages(
      <ProjectDetail params={Promise.resolve({ id: "project" })} />,
    );
  });
}

it("shows every Hosted Project Claim and counts only submitted Claims awaiting review", async () => {
  const statuses = [
    null,
    "in_preparation",
    "submitted",
    "correction_requested",
    "approved",
    "paid",
    "rejected",
    "submitted",
  ] as const;
  useProject.mockReturnValue({
    data: {
      id: "project",
      relationship: "hosted",
      partnerOrganizations: statuses.map(partnership),
    },
  });
  await renderDetail();

  expect(screen.getByTestId("project-claims-in-review")).toHaveAttribute(
    "data-count",
    "2",
  );
  const rows = screen.getAllByTestId("claim-status");
  expect(rows.map((row) => row.dataset.status)).toEqual([
    "in_preparation",
    ...statuses.slice(1),
  ]);
  statuses.forEach((status, index) => {
    const link = screen.queryByTestId(
      `project-claim-review-partnership-${index}`,
    );
    if (status === null || status === "in_preparation") {
      expect(link).toBeNull();
    } else {
      expect(link).toHaveAttribute(
        "href",
        `/app/claim-reviews/partnership-${index}`,
      );
    }
  });
});

it("shows the Partner Project Claim in preparation before its first save", async () => {
  useProject.mockReturnValue({
    data: {
      id: "project",
      relationship: "partner",
      hostingOrganization: { name: "Organizer" },
      partnership: partnership(null, 0),
    },
  });
  await renderDetail();

  expect(screen.getByTestId("claim-status")).toHaveAttribute(
    "data-status",
    "in_preparation",
  );
});

it("opens the Claim Review panel preference without changing the Project panel pref", async () => {
  useProject.mockReturnValue({
    data: {
      id: "project",
      relationship: "hosted",
      partnerOrganizations: [partnership("submitted", 0)],
    },
  });
  await renderDetail();
  const link = screen.getByTestId("project-claim-review-partnership-0");
  await act(async () => {
    link.dispatchEvent(
      new MouseEvent("click", { bubbles: true, cancelable: true }),
    );
  });

  expect(readBrowserPreference(claimsPanel).open).toBe(true);
  expect(readBrowserPreference(projectsPanel).open).toBe(false);
});
