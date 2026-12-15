"use client";

import type { ReactNode } from "react";

import { PanelOpenTrigger } from "@/features/shell/components/panel-controls";
import { SidePanel } from "@/features/shell/components/side-panel";
import { usePathname } from "@/lib/i18n/routing";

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
  const settings = usePathname() === "/app/settings";

  return (
    <div className="relative flex min-w-0 flex-1">
      {context}
      <main
        data-shell-region="work"
        data-work={settings ? undefined : "region"}
        className={`relative min-w-0 flex-1 ${settings ? "overflow-hidden" : "overflow-y-auto"}`}
      >
        {children}
        {!settings && <PanelOpenTrigger />}
      </main>
      {settings ? (
        panel
      ) : (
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
