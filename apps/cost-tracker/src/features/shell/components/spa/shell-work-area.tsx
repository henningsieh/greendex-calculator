"use client";

import { useTranslations } from "@greendex/i18n/client";
import { useSelectedLayoutSegment } from "next/navigation";
import { useLayoutEffect, useRef, type ReactNode } from "react";

import {
  PanelControls,
  PanelOpenTrigger,
} from "@/features/shell/components/panel-controls";
import { SidePanel } from "@/features/shell/components/side-panel";
import { readBrowserPreference } from "@/lib/ui-preferences/browser";
import {
  shellPanelPreference,
  type ShellPanelState,
  type WorkspaceDestination,
} from "@/lib/ui-preferences/definitions";

export function ShellWorkArea({
  children,
  context,
  panel,
  workspaceTitle,
  panelStates,
  availability,
}: {
  children: ReactNode;
  context: ReactNode;
  panel: ReactNode;
  workspaceTitle: string;
  panelStates: Record<WorkspaceDestination, ShellPanelState>;
  availability: { projects: boolean; claims: boolean; partners: boolean };
}) {
  const destination = useSelectedLayoutSegment();
  const t = useTranslations("shell");
  const settings = destination === "settings";
  const workspace =
    destination === "projects" ||
    destination === "claims" ||
    destination === "partners"
      ? destination
      : null;
  const hasWorkspacePanel = workspace !== null && availability[workspace];
  const areaRef = useRef<HTMLDivElement>(null);
  const initial = panelStates[workspace ?? "projects"];

  useLayoutEffect(() => {
    const root = areaRef.current;
    if (!root) return;
    root.dataset.workspaceDestination = workspace ?? "";
    if (!workspace) return;
    const state = readBrowserPreference(shellPanelPreference(workspace));
    root.dataset.panel = state.open ? "open" : "closed";
    root.dataset.panelExpanded = state.expanded ? "true" : "false";
    root.style.setProperty("--panel-width", `${state.width}px`);
    const expand = root.querySelector<HTMLElement>("[data-panel-expand]");
    expand?.setAttribute("aria-expanded", String(state.expanded));
    expand?.setAttribute(
      "aria-label",
      state.expanded ? t("panel.restore") : t("panel.expand"),
    );
    root
      .querySelector<HTMLElement>("[data-panel-edge]")
      ?.setAttribute("aria-valuenow", String(state.width));
  }, [workspace, t]);

  return (
    <div
      ref={areaRef}
      data-shell="region"
      data-workspace-destination={workspace ?? undefined}
      data-panel={initial.open ? "open" : "closed"}
      data-panel-expanded={initial.expanded ? "true" : "false"}
      style={{ "--panel-width": `${initial.width}px` } as React.CSSProperties}
      className="relative flex min-w-0 flex-1"
    >
      {workspace && !hasWorkspacePanel ? null : context}
      <main
        data-shell-region="work"
        data-work={hasWorkspacePanel ? "region" : undefined}
        className={`relative min-w-0 flex-1 ${settings ? "overflow-hidden" : "overflow-y-auto"}`}
      >
        {children}
        {hasWorkspacePanel && <PanelOpenTrigger />}
      </main>
      {hasWorkspacePanel && (
        <SidePanel
          hideTitle={workspace !== "projects"}
          scope="workspace"
          title={workspaceTitle}
          controls={<PanelControls key={workspace} state={initial} />}
        >
          {panel}
        </SidePanel>
      )}
    </div>
  );
}
