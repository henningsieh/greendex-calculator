"use client";

import { useTranslations } from "@greendex/i18n/client";
import { useSelectedLayoutSegment } from "next/navigation";
import type { ReactNode } from "react";

import {
  PanelControls,
  PanelOpenTrigger,
  type PanelLabelKeys,
} from "@/features/shell/components/panel-controls";
import { SidePanel } from "@/features/shell/components/side-panel";
import type { ShellPanelState } from "@/lib/ui-preferences/definitions";

const projectLabels: PanelLabelKeys = {
  close: "panel.projectClose",
  expand: "panel.projectExpand",
  resize: "panel.projectResize",
  restore: "panel.projectRestore",
};

export function ShellWorkArea({
  children,
  context,
  panel,
  workspaceTitle,
  workspaceControls,
  panelState,
}: {
  children: ReactNode;
  context: ReactNode;
  panel: ReactNode;
  workspaceTitle: string;
  workspaceControls: ReactNode;
  panelState: ShellPanelState;
}) {
  const destination = useSelectedLayoutSegment();
  const settings = destination === "settings";
  const hasWorkspacePanel = destination === "projects";
  const t = useTranslations("shell");
  const label = hasWorkspacePanel ? t("panel.project") : workspaceTitle;
  const openerLabel = hasWorkspacePanel
    ? t("panel.projectOpen")
    : t("panel.open");
  const controls = hasWorkspacePanel ? (
    <PanelControls state={panelState} labels={projectLabels} />
  ) : (
    workspaceControls
  );

  return (
    <div className="relative flex min-w-0 flex-1">
      {context}
      <main
        data-shell-region="work"
        data-work={hasWorkspacePanel ? "region" : undefined}
        className={`relative min-w-0 flex-1 ${settings ? "overflow-hidden" : "overflow-y-auto"}`}
      >
        {children}
        {hasWorkspacePanel && <PanelOpenTrigger label={openerLabel} />}
      </main>
      {hasWorkspacePanel && (
        <SidePanel scope="workspace" label={label} controls={controls}>
          {panel}
        </SidePanel>
      )}
    </div>
  );
}
