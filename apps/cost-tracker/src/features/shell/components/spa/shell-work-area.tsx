"use client";

import { useTranslations } from "@greendex/i18n/client";
import { useParams, useSelectedLayoutSegment } from "next/navigation";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  OrganizationPanelProvider,
  useOrganizationPanel,
} from "@/features/organizations/components/spa/organization-panel-context";
import { useProject } from "@/features/participations/components/spa/workspace-data";
import {
  PartnersPanelProvider,
  usePartnersPanel,
} from "@/features/partnerships/components/spa/partners-panel-context";
import {
  PanelControls,
  PanelOpenTrigger,
  type PanelLabelKeys,
} from "@/features/shell/components/panel-controls";
import { SidePanel } from "@/features/shell/components/side-panel";
import { WorkspacePlaceholderAvailability } from "@/features/shell/components/spa/workspace-placeholder";
import { readBrowserPreference } from "@/lib/ui-preferences/browser";
import {
  shellPanelPreference,
  isWorkspaceDestination,
  type WorkspaceDestination,
  type ShellPanelState,
} from "@/lib/ui-preferences/definitions";

const projectLabels: PanelLabelKeys = {
  close: "panel.projectClose",
  expand: "panel.projectExpand",
  resize: "panel.projectResize",
  restore: "panel.projectRestore",
};

type WorkAreaProps = {
  children: ReactNode;
  context: ReactNode;
  panel: ReactNode;
  workspaceTitle: string;
  activeOrganizationId?: string | null;
  panelStates: Record<WorkspaceDestination, ShellPanelState>;
  availability: {
    projects: boolean;
    claims: boolean;
    partners: boolean;
    organization: boolean;
  };
};

export function ShellWorkArea(props: WorkAreaProps) {
  const destination = useSelectedLayoutSegment();
  const params = useParams();
  const id =
    destination === "projects" &&
    props.availability.projects &&
    typeof params.id === "string"
      ? params.id
      : null;
  const [selection, setSelection] = useState<{ id: string; name: string } | null>(
    null,
  );
  const contents = (
    <WorkspacePlaceholderAvailability value={props.availability}>
      {id && <ProjectName id={id} onName={setSelection} />}
      <WorkArea
        {...props}
        projectName={selection?.id === id ? selection.name : undefined}
      />
    </WorkspacePlaceholderAvailability>
  );
  if (destination === "organization") {
    return <OrganizationPanelProvider>{contents}</OrganizationPanelProvider>;
  }
  if (destination === "partners" && props.availability.partners) {
    const scope = JSON.stringify([
      props.activeOrganizationId,
      params.organizationId,
    ]);
    return <PartnersPanelProvider key={scope}>{contents}</PartnersPanelProvider>;
  }
  return contents;
}

function ProjectName({
  id,
  onName,
}: {
  id: string;
  onName: (project: { id: string; name: string } | null) => void;
}) {
  const project = useProject(id)?.data;
  useEffect(() => {
    onName(project?.id === id ? { id, name: project.name } : null);
  }, [id, project, onName]);
  return null;
}

function restoreWorkspacePanel(
  root: HTMLDivElement,
  workspace: WorkspaceDestination | null,
  organizationSelected: boolean,
) {
  delete root.dataset.panelMotion;
  if (!workspace) return;
  const state = readBrowserPreference(shellPanelPreference(workspace));
  const isOrganization = workspace === "organization";
  // Organization selection is authoritative because preference writes can fail.
  const open = isOrganization ? organizationSelected : state.open;
  const expanded = (!isOrganization || organizationSelected) && state.expanded;
  root.dataset.panel = open ? "open" : "closed";
  root.dataset.panelExpanded = String(expanded);
  root.style.setProperty("--panel-width", `${state.width}px`);
  // Next can retain an inactive Settings editor inside the work region.
  const controls = root.querySelector(":scope > [data-shell-panel]");
  const expand = controls?.querySelector<HTMLElement>("[data-panel-expand]");
  expand?.setAttribute("aria-expanded", String(expanded));
  const expandLabel = expanded
    ? expand?.dataset.restoreLabel
    : expand?.dataset.expandLabel;
  if (expandLabel) expand?.setAttribute("aria-label", expandLabel);
  controls
    ?.querySelector<HTMLElement>("[data-panel-edge]")
    ?.setAttribute("aria-valuenow", String(state.width));
}

function workspacePanelLabel(
  t: ReturnType<typeof useTranslations<"shell">>,
  workspace: WorkspaceDestination | null,
  workspaceTitle: string,
  projectName: string | undefined,
) {
  switch (workspace) {
    case "projects":
      return projectName
        ? t("panel.projectNamed", { name: projectName })
        : t("panel.project");
    case "claims":
      return t("nav.claimReviews");
    case "partners":
      return t("nav.partnerOrganizations");
    default:
      return workspaceTitle;
  }
}

function keepsBareWorkspaceSlots(workspace: WorkspaceDestination | null) {
  // Next must visit these slots to validate the navigation, even when denied.
  return workspace === null || workspace === "claims" || workspace === "partners";
}

function WorkArea({
  children,
  context,
  panel,
  workspaceTitle,
  panelStates,
  availability,
  projectName,
}: WorkAreaProps & { projectName?: string }) {
  const destination = useSelectedLayoutSegment();
  const t = useTranslations("shell");
  const organizationPanel = useOrganizationPanel();
  const partnersPanel = usePartnersPanel();
  const isOrganization = destination === "organization";
  const hasOrganizationAction = Boolean(organizationPanel?.selection);
  const settings = destination === "settings";
  const workspace = isWorkspaceDestination(destination) ? destination : null;
  const hasWorkspacePanel = workspace !== null && availability[workspace];
  const keepBareSlots = keepsBareWorkspaceSlots(workspace);
  const areaRef = useRef<HTMLDivElement>(null);
  const isProject = workspace === "projects";
  const label = workspacePanelLabel(t, workspace, workspaceTitle, projectName);
  const openerLabel = t("panel.contextualAction", {
    action: t(isProject ? "panel.projectOpen" : "panel.open"),
    context: label,
  });
  const initial = panelStates[workspace ?? "projects"];
  const effectiveInitial = isOrganization
    ? { ...initial, open: false, expanded: false }
    : initial;
  const controls = isProject ? (
    <PanelControls
      key={workspace}
      state={initial}
      labels={projectLabels}
      context={label}
    />
  ) : (
    <PanelControls
      key={workspace}
      state={effectiveInitial}
      context={label}
      onClose={partnersPanel?.close}
      onClosed={isOrganization ? organizationPanel?.close : undefined}
    />
  );

  useLayoutEffect(() => {
    const root = areaRef.current;
    if (!root) return;
    restoreWorkspacePanel(root, workspace, hasOrganizationAction);
  }, [workspace, t, hasOrganizationAction]);

  return (
    <div
      ref={areaRef}
      data-shell="workspace"
      data-workspace-destination={workspace ?? undefined}
      data-panel={hasWorkspacePanel && effectiveInitial.open ? "open" : "closed"}
      data-panel-expanded={
        hasWorkspacePanel && effectiveInitial.expanded ? "true" : "false"
      }
      style={{ "--panel-width": `${initial.width}px` } as React.CSSProperties}
      className={`relative flex min-w-0 flex-1 overflow-clip ${workspace === "partners" ? "max-md:flex-col" : ""}`}
    >
      {hasWorkspacePanel || keepBareSlots ? context : null}
      <main
        data-shell-region="work"
        tabIndex={-1}
        data-work={hasWorkspacePanel ? "region" : undefined}
        className={`relative min-w-0 flex-1 ${settings ? "overflow-hidden" : "overflow-y-auto"}`}
      >
        {children}
        {hasWorkspacePanel && !isOrganization && (
          <PanelOpenTrigger label={openerLabel} />
        )}
      </main>
      {/* Keep empty reset slots in the tree on destinations without a workspace. */}
      {hasWorkspacePanel ? (
        <SidePanel scope="workspace" label={label} controls={controls}>
          {panel}
        </SidePanel>
      ) : keepBareSlots ? (
        panel
      ) : null}
    </div>
  );
}
