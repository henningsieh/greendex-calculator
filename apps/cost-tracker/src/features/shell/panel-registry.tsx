"use client";

import { ClaimReviewPanel } from "@/features/claims/components/spa/claim-review-panel";
import { PartnerClaimWorkspace } from "@/features/claims/components/spa/partner-claim-workspace";
import { PayoutAccountsPanel } from "@/features/claims/components/spa/payout-accounts-panel";
import { HostPeople } from "@/features/participations/components/spa/host-people";
import { PartnerPeople } from "@/features/participations/components/spa/partner-people";
import type { Project } from "@/features/participations/components/spa/workspace-data";
import { Partners } from "@/features/partnerships/components/spa/project-partners";
import { ProjectManagementIcon } from "@/features/projects/components/spa/project-management-label";

export type PanelScope = "project" | "claim" | "dashboard" | "settings";

type ProjectPanelDefinition = {
  id: string;
  scope: "project";
  panelClassName: string;
  available?: (project: Pick<Project, "relationship"> | undefined) => boolean;
  label: (project: Project) => {
    key:
      | "panel.participants"
      | "panel.participations"
      | "workspace.statPartners"
      | "panel.manage"
      | "panel.claim"
      | "panel.payoutAccounts";
    icon?: React.ReactNode;
    count?: number;
  };
  render: (project: Project) => React.ReactNode;
};

type ClaimPanelDefinition = {
  id: "review";
  scope: "claim";
  panelClassName: string;
  labelKey: "review.title";
  render: (partnershipId: string) => React.ReactNode;
};

const panelRegistry: readonly ProjectPanelDefinition[] = [
  {
    id: "people",
    scope: "project",
    panelClassName: "space-y-4",
    label: (project) => ({
      key:
        project.relationship === "hosted"
          ? "panel.participants"
          : "panel.participations",
      count: project.participantCount,
    }),
    render: (project) =>
      project.relationship === "hosted" ? (
        <HostPeople project={project} />
      ) : (
        <PartnerPeople project={project} manage={false} />
      ),
  },
  {
    id: "claim",
    scope: "project",
    panelClassName: "min-w-0",
    available: (project) => project?.relationship === "partner",
    label: () => ({ key: "panel.claim" }),
    render: (project) =>
      project.relationship === "partner" ? (
        <PartnerClaimWorkspace project={project} />
      ) : null,
  },
  {
    id: "manage",
    scope: "project",
    panelClassName: "space-y-3",
    label: (project) => ({
      key:
        project.relationship === "hosted"
          ? "workspace.statPartners"
          : "panel.manage",
      icon: <ProjectManagementIcon hosted={project.relationship === "hosted"} />,
      count:
        project.relationship === "hosted"
          ? project.partnerOrganizations.length
          : undefined,
    }),
    render: (project) =>
      project.relationship === "hosted" ? (
        <Partners project={project} />
      ) : (
        <PartnerPeople project={project} manage />
      ),
  },
  {
    id: "payout-accounts",
    scope: "project",
    panelClassName: "space-y-4",
    available: (project) => project?.relationship === "partner",
    label: () => ({ key: "panel.payoutAccounts" }),
    render: (project) =>
      project.relationship === "partner" ? (
        <PayoutAccountsPanel project={project} />
      ) : null,
  },
] satisfies readonly ProjectPanelDefinition[];

const claimPanelRegistry = [
  {
    id: "review",
    scope: "claim",
    panelClassName: "space-y-4",
    labelKey: "review.title",
    render: (partnershipId: string) => (
      <ClaimReviewPanel partnershipId={partnershipId} />
    ),
  },
] as const satisfies readonly ClaimPanelDefinition[];

export function resolvePanels(
  scope: "project",
  project?: Pick<Project, "relationship">,
): readonly ProjectPanelDefinition[];
export function resolvePanels(scope: "claim"): readonly ClaimPanelDefinition[];
export function resolvePanels(
  scope: Exclude<PanelScope, "project" | "claim">,
): readonly [];
export function resolvePanels(
  scope: PanelScope,
  project?: Pick<Project, "relationship">,
): readonly ProjectPanelDefinition[] | readonly ClaimPanelDefinition[] {
  if (scope === "claim") return claimPanelRegistry;
  return panelRegistry.filter(
    (panel) =>
      panel.scope === scope &&
      (panel.available === undefined || panel.available(project) !== false),
  );
}

export function resolvePanelSelection<T extends { id: string }>(
  panels: readonly T[],
  saved: string | undefined,
): T["id"] | null {
  return (panels.find((panel) => panel.id === saved) ?? panels[0])?.id ?? null;
}
