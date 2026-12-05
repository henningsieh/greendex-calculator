import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { renderWithMessages as render } from "@/__tests__/render-with-messages";
import { ClaimReviewLoading } from "@/features/claims/components/claim-review-loading";
import { ClaimReviewQueueLoading } from "@/features/claims/components/claim-review-queue-loading";
import { ClaimReviewQueuePageLoading } from "@/features/claims/components/claim-review-queue-page-loading";
import { ClaimWorkspaceLoading } from "@/features/claims/components/claim-workspace-loading";
import { OrganizationPageSkeleton } from "@/features/organizations/components/organization-loading-states";
import {
  PartnershipParticipantsSkeleton,
  ParticipantDetailsSkeleton,
  HostedParticipantsSkeleton,
} from "@/features/participations/components/loading-skeletons";
import {
  ProjectPartnershipsSkeleton,
  PartnerOrganizationsSkeleton,
} from "@/features/partnerships/components/partnership-loading-states";
import { ProjectWorkspaceLoading } from "@/features/projects/components/project-workspace-loading";
import { ProjectsPageLoading } from "@/features/projects/components/projects-page-loading";

describe("Cost Tracker Project loading states", () => {
  it.each([ClaimReviewQueueLoading, ClaimReviewQueuePageLoading])(
    "keeps only the Claims queue shell visible while awaiting data",
    (Fallback) => {
      const { container } = render(<Fallback />);
      expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
      const metrics = screen.getByTestId("claim-queue-metrics");
      expect(metrics.closest("section")?.children).toHaveLength(3);
      expect(screen.getByRole("textbox")).toBeDisabled();
      expect(screen.queryByRole("table")).not.toBeInTheDocument();
      expect(container.querySelector('[data-slot="card"]')).toBeNull();
      expect(screen.queryByTestId("next-claim-page")).not.toBeInTheDocument();
    },
  );

  it.each([
    ["Projects", <ProjectsPageLoading key="projects" />],
    ["Partners", <PartnerOrganizationsSkeleton key="partner-organizations" />],
  ])("renders an accessible %s skeleton", (_name, skeleton) => {
    render(skeleton);

    expect(screen.getByRole("status")).toBeTruthy();
    expect(screen.getAllByTestId("loading-skeleton").length).toBeGreaterThan(2);
  });
});

const workspaceLoadingStates = [
  ["Claim workspace", ClaimWorkspaceLoading],
  ["Claim review", ClaimReviewLoading],
  ["Partnership Participations", PartnershipParticipantsSkeleton],
  ["Participation details", ParticipantDetailsSkeleton],
  ["Hosted Participations", HostedParticipantsSkeleton],
  ["Project Partnerships", ProjectPartnershipsSkeleton],
  ["Project workspace", ProjectWorkspaceLoading],
] as const;

it.each(workspaceLoadingStates)(
  "%s keeps its accessible loading region and card frame",
  (_name, Section) => {
    const section = render(<Section />);
    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
    expect(
      section.container.querySelectorAll('[data-slot="card"]').length,
    ).toBeGreaterThan(0);
    expect(
      section.container.querySelectorAll('[data-slot="skeleton"]').length,
    ).toBeGreaterThan(2);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  },
);

it("includes the Claim document and decision sections", () => {
  const { container } = render(<ClaimReviewLoading />);
  expect(container.querySelector('[data-variant="claim-band"]')).toBeTruthy();
  expect(container.querySelector('[data-variant="document"]')).toBeTruthy();
  expect(container.querySelector('[data-variant="action"]')).toBeTruthy();
});

it.each([["details", ParticipantDetailsSkeleton]])(
  "uses the shared page seam for the %s route fallback",
  (_name, Skeleton) => {
    render(<Skeleton />);
    const header = screen.getByTestId("protected-page-header");
    const body = screen.getByTestId("protected-page-body");
    expect(header.nextElementSibling).toBe(body);
    expect(header.parentElement).toHaveClass("gap-6");
  },
);

it.each([
  ["Host", HostedParticipantsSkeleton],
  ["Partner", PartnershipParticipantsSkeleton],
])("keeps the %s fallback body-only", (_name, Skeleton) => {
  render(<Skeleton />);
  expect(screen.queryByTestId("protected-page-header")).not.toBeInTheDocument();
  expect(screen.queryByTestId("protected-page-body")).not.toBeInTheDocument();
});

it.each([
  { count: undefined, cards: 3, empty: false, filters: false },
  { count: 0, cards: 0, empty: true, filters: false },
  { count: 1, cards: 1, empty: false, filters: false },
  { count: 6, cards: 3, empty: false, filters: false },
  { count: 7, cards: 3, empty: false, filters: true },
])(
  "renders the pending Joined layout for $count Participations",
  ({ count, cards, empty, filters }) => {
    const project =
      count === undefined
        ? undefined
        : {
            name: "Workshop",
            country: "FR",
            location: "Paris",
            startDate: new Date("2026-03-10T00:00:00Z"),
            endDate: new Date("2026-03-15T00:00:00Z"),
            hostingOrganization: { id: "host-9", name: "Hosting Organization" },
            participantCount: count,
            archived: false,
          };
    render(<PartnershipParticipantsSkeleton project={project} />);

    const joined = screen.getByTestId("joined-participants");
    const view = within(joined);
    expect(view.getByRole("heading", { level: 2 })).toBeVisible();
    expect(view.queryByTestId("joined-participations-count") != null).toBe(
      !empty,
    );
    expect(view.queryByTestId("joined-participants-empty") != null).toBe(empty);
    expect(joined.querySelectorAll('[data-variant="ember"]')).toHaveLength(cards);
    if (filters) {
      expect(view.getByTestId("joined-participant-search")).toBeDisabled();
      expect(view.getByTestId("joined-participant-agreement")).toBeDisabled();
    } else {
      expect(
        view.queryByTestId("joined-participant-filters"),
      ).not.toBeInTheDocument();
    }
    expect(view.queryByRole("link")).not.toBeInTheDocument();
    expect(view.queryByRole("button")).not.toBeInTheDocument();
  },
);

it.each([
  ["Projects", ProjectsPageLoading],
  ["Partners", PartnerOrganizationsSkeleton],
  ["Organization", OrganizationPageSkeleton],
  ["Claims", ClaimReviewQueuePageLoading],
])("uses the shared header and body seam for %s loading", (_name, Skeleton) => {
  render(<Skeleton />);
  const header = screen.getByTestId("protected-page-header");
  const body = screen.getByTestId("protected-page-body");
  expect(header.nextElementSibling).toBe(body);
  expect(header.parentElement).toHaveClass("gap-6");
  expect(body.querySelector('[data-slot="skeleton"]')).toBeTruthy();
});
