import { screen } from "@testing-library/react";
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
  it("mirrors the Claims queue page shell in one loading region", () => {
    const route = render(<ClaimReviewQueueLoading />);
    expect(route.container.querySelectorAll("output")).toHaveLength(1);
    expect(route.container.querySelector("section.mt-6")).toBeNull();
    expect(
      route.container.querySelectorAll('[data-slot="skeleton"]').length,
    ).toBeGreaterThan(2);
  });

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
