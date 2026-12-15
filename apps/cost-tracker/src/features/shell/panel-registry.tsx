"use client";

import { HostPeople } from "@/features/participations/components/spa/host-people";
import { PartnerPeople } from "@/features/participations/components/spa/partner-people";
import type { Project } from "@/features/participations/components/spa/workspace-data";
import { Partners } from "@/features/partnerships/components/spa/project-partners";
import { ProjectManagementIcon } from "@/features/projects/components/spa/project-management-label";

export type PanelScope = "project" | "dashboard" | "settings";

type ProjectPanelDefinition = {
  id: string;
  scope: "project";
  panelClassName: string;
  label: (project: Project) => {
    key:
      | "panel.participants"
      | "panel.participations"
      | "workspace.statPartners"
      | "panel.manage";
    icon?: React.ReactNode;
    count?: number;
  };
  render: (project: Project) => React.ReactNode;
};

const panelRegistry = [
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
] as const satisfies readonly ProjectPanelDefinition[];

export function resolvePanels(
  scope: PanelScope,
): readonly ProjectPanelDefinition[] {
  return panelRegistry.filter((panel) => panel.scope === scope);
}

export function resolvePanelSelection(
  panels: readonly ProjectPanelDefinition[],
  saved: string | undefined,
) {
  return panels.find((panel) => panel.id === saved)?.id ?? panels[0]?.id ?? null;
}
