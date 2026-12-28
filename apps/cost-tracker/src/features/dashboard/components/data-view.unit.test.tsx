import { screen } from "@testing-library/react";
import { beforeAll, expect, it } from "vitest";

import { renderWithMessages } from "@/__tests__/render-with-messages";
import { DataView } from "@/features/dashboard/components/data-view";
import type { DashboardData } from "@/features/dashboard/types";

beforeAll(() => {
  Element.prototype.getAnimations = () => [];
  Element.prototype.scrollIntoView = () => {};
});

const emptyHosted = {
  scope: "hosted" as const,
  rows: [],
  metrics: {
    whole: { projectCount: 0, partnerOrganizationCount: 0 },
    filtered: { projectCount: 0, partnerOrganizationCount: 0 },
  },
  partnerOptions: [],
};

const emptyPartner = {
  scope: "partner" as const,
  rows: [],
  metrics: {
    whole: { projectCount: 0 },
    filtered: { projectCount: 0 },
  },
};

function data(overrides: Partial<DashboardData>): DashboardData {
  return {
    hosted: null,
    partner: null,
    claimsToReview: null,
    ...overrides,
  };
}

const figureTestIds = [
  "spa-stat-hosted-total",
  "spa-stat-hosted-open",
  "spa-stat-hosted-ready",
  "spa-stat-partner-total",
  "spa-stat-partner-open",
  "spa-stat-claims-to-review",
] as const;

it("omits Hosted sections and unread figures for partner-only access", () => {
  renderWithMessages(
    <DataView
      data={data({
        partner: emptyPartner,
        claimsToReview: null,
      })}
    />,
  );

  expect(screen.getByTestId("spa-stat-partner-total")).toHaveAttribute(
    "data-value",
    "0",
  );
  expect(screen.getByTestId("spa-stat-partner-open")).toHaveAttribute(
    "data-value",
    "0",
  );
  for (const testId of [
    "spa-stat-hosted-total",
    "spa-stat-hosted-open",
    "spa-stat-hosted-ready",
    "spa-stat-claims-to-review",
    "spa-tabs",
    "spa-status-donut",
    "spa-readiness-meter",
    "spa-dashboard-footer",
  ])
    expect(screen.queryByTestId(testId)).not.toBeInTheDocument();
});

it("keeps measured zeros and Hosted sections for an authorized empty Owner", () => {
  renderWithMessages(
    <DataView
      data={data({
        hosted: emptyHosted,
        partner: emptyPartner,
        claimsToReview: 0,
      })}
    />,
  );

  for (const testId of figureTestIds)
    expect(screen.getByTestId(testId)).toHaveAttribute("data-value", "0");
  expect(screen.getByTestId("spa-tabs")).toBeVisible();
  expect(screen.getByTestId("spa-status-donut")).toBeVisible();
  expect(screen.getByTestId("spa-readiness-meter")).toBeVisible();
  expect(screen.getByTestId("spa-dashboard-footer")).toBeVisible();
});

it("omits Partner figures when Partner scope is unreadable", () => {
  renderWithMessages(
    <DataView
      data={data({
        hosted: emptyHosted,
        partner: null,
        claimsToReview: 0,
      })}
    />,
  );

  expect(screen.getByTestId("spa-stat-hosted-total")).toHaveAttribute(
    "data-value",
    "0",
  );
  expect(screen.getByTestId("spa-stat-claims-to-review")).toHaveAttribute(
    "data-value",
    "0",
  );
  expect(screen.queryByTestId("spa-stat-partner-total")).not.toBeInTheDocument();
  expect(screen.queryByTestId("spa-stat-partner-open")).not.toBeInTheDocument();
  expect(screen.getByTestId("spa-tabs")).toBeVisible();
});
