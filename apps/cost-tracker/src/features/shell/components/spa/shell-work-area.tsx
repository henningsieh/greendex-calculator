"use client";

import { useTranslations } from "@greendex/i18n/client";
import {
  useParams,
  useSearchParams,
  useSelectedLayoutSegment,
} from "next/navigation";
import { useQueryState } from "nuqs";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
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
  ProjectCreation,
  type ProjectCreationSource,
} from "@/features/projects/components/spa/project-creation";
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
  canCreateProject?: boolean;
  panelStates: Record<WorkspaceDestination, ShellPanelState>;
  availability: {
    projects: boolean;
    "claim-reviews": boolean;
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
        creationOrganizationId={
          props.canCreateProject &&
          props.availability.projects &&
          destination === "projects" &&
          !id
            ? (props.activeOrganizationId ?? null)
            : null
        }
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
  creatingProject: boolean,
) {
  delete root.dataset.panelMotion;
  if (!workspace) return;
  const state = readBrowserPreference(shellPanelPreference(workspace));
  const isOrganization = workspace === "organization";
  // Organization selection is authoritative because preference writes can fail.
  const open =
    creatingProject || (isOrganization ? organizationSelected : state.open);
  const expanded =
    !creatingProject &&
    (!isOrganization || organizationSelected) &&
    state.expanded;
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
  creatingProject: boolean,
) {
  switch (workspace) {
    case "projects":
      if (creatingProject) return t("panel.projectCreate");
      return projectName
        ? t("panel.projectNamed", { name: projectName })
        : t("panel.project");
    case "claim-reviews":
      return t("nav.claimReviews");
    case "partners":
      return t("nav.partnerOrganizations");
    default:
      return workspaceTitle;
  }
}

function keepsBareWorkspaceSlots(workspace: WorkspaceDestination | null) {
  return (
    workspace === null ||
    workspace === "claim-reviews" ||
    workspace === "partners"
  );
}

function initialWorkspacePanelState(
  saved: ShellPanelState,
  available: boolean,
  organization: boolean,
  creatingProject: boolean,
): ShellPanelState {
  if (!available || organization)
    return { ...saved, open: false, expanded: false };
  if (creatingProject) return { ...saved, open: true, expanded: false };
  return saved;
}

function useProjectCreation(
  organizationId: string | null,
  area: RefObject<HTMLDivElement | null>,
) {
  const committedPanel = useSearchParams().get("panel");
  const [, queuePanel] = useQueryState("panel", { shallow: true });
  const opener = useRef<ProjectCreationSource>(null);
  const [closeBlocked, setCloseBlocked] = useState(false);
  const enabled = organizationId !== null;
  const active = enabled && committedPanel === "new";

  function open(source: ProjectCreationSource) {
    if (active) {
      area.current
        ?.querySelector<HTMLElement>(":scope > [data-shell-panel]")
        ?.focus();
      return;
    }
    opener.current = source;
    void queuePanel("new", { history: "push" });
  }

  function close() {
    if (!closeBlocked) void queuePanel(null, { history: "replace" });
  }

  const restoreFocus = useCallback(() => {
    const source = opener.current ?? "header";
    opener.current = null;
    if (!enabled) return;
    const root = area.current;
    const work = root?.querySelector(":scope > [data-work]");
    const target =
      work?.querySelector<HTMLElement>(
        `[data-project-create-trigger="${source}"]`,
      ) ??
      work?.querySelector<HTMLElement>('[data-project-create-trigger="header"]');
    target?.focus({ preventScroll: true });
    if (target && target.ownerDocument.activeElement === target) return;
    if (root?.dataset.panel === "open")
      root
        .querySelector<HTMLElement>(":scope > [data-shell-panel]")
        ?.focus({ preventScroll: true });
  }, [area, enabled]);

  return {
    context:
      organizationId === null
        ? null
        : { active, organizationId, open, close, setCloseBlocked },
    active,
    restoreFocus,
    close: active ? close : undefined,
    closeDisabled: active && closeBlocked,
  };
}

function WorkArea({
  children,
  context,
  panel,
  workspaceTitle,
  panelStates,
  availability,
  projectName,
  creationOrganizationId,
}: WorkAreaProps & {
  projectName?: string;
  creationOrganizationId: string | null;
}) {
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
  const creation = useProjectCreation(creationOrganizationId, areaRef);
  const { active: creatingProject, restoreFocus } = creation;
  const wasCreating = useRef(false);
  const isProject = workspace === "projects";
  const label = workspacePanelLabel(
    t,
    workspace,
    workspaceTitle,
    projectName,
    creatingProject,
  );
  const openerLabel = t("panel.contextualAction", {
    action: t(isProject ? "panel.projectOpen" : "panel.open"),
    context: label,
  });
  const initial = initialWorkspacePanelState(
    panelStates[workspace ?? "projects"],
    hasWorkspacePanel,
    isOrganization,
    creatingProject,
  );

  const controls = (
    <PanelControls
      key={creatingProject ? "project-creation" : workspace}
      state={initial}
      labels={isProject ? projectLabels : undefined}
      context={label}
      onClose={creation.close ?? partnersPanel?.close}
      closeDisabled={creation.closeDisabled}
      onClosed={isOrganization ? organizationPanel?.close : undefined}
    />
  );

  useLayoutEffect(() => {
    const root = areaRef.current;
    if (!root) return;
    restoreWorkspacePanel(
      root,
      workspace,
      hasOrganizationAction,
      creatingProject,
    );
    if (creatingProject) {
      root
        .querySelector<HTMLElement>(":scope > [data-shell-panel]")
        ?.focus({ preventScroll: true });
    } else if (wasCreating.current) {
      restoreFocus();
    }
    wasCreating.current = creatingProject;
  }, [workspace, t, hasOrganizationAction, creatingProject, restoreFocus]);

  return (
    <ProjectCreation value={creation.context}>
      <div
        ref={areaRef}
        data-shell="workspace"
        data-workspace-destination={workspace ?? undefined}
        data-panel={initial.open ? "open" : "closed"}
        data-panel-expanded={String(initial.expanded)}
        data-panel-mode={creatingProject ? "creation" : undefined}
        style={{ "--panel-width": `${initial.width}px` } as React.CSSProperties}
        className={`relative flex min-w-0 flex-1 overflow-clip ${workspace === "partners" || workspace === "claim-reviews" ? "max-md:flex-col" : ""}`}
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
    </ProjectCreation>
  );
}
