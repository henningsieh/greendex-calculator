"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import type { ReactNode } from "react";

import { PanelOpenTrigger } from "@/features/shell/components/panel-controls";
import { SidePanel } from "@/features/shell/components/side-panel";

export function ShellWorkArea({
  children,
  context,
  panel,
  workspaceTitle,
  workspaceControls,
}: {
  children: ReactNode;
  context: ReactNode;
  panel: ReactNode;
  workspaceTitle: string;
  workspaceControls: ReactNode;
}) {
  const destination = useSelectedLayoutSegment();
  const settings = destination === "settings";
  const hasWorkspacePanel = destination === "projects";

  return (
    <div className="relative flex min-w-0 flex-1">
      {context}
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
          scope="workspace"
          title={workspaceTitle}
          controls={workspaceControls}
        >
          {panel}
        </SidePanel>
      )}
    </div>
  );
}
