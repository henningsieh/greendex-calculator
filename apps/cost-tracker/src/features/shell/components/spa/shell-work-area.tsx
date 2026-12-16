"use client";

import { useTranslations } from "@greendex/i18n/client";
import type { ReactNode } from "react";

import {
  PanelControls,
  PanelOpenTrigger,
  type PanelLabelKeys,
} from "@/features/shell/components/panel-controls";
import { SidePanel } from "@/features/shell/components/side-panel";
import { usePathname } from "@/lib/i18n/routing";

const projectLabels: PanelLabelKeys = {
  close: "panel.projectClose",
  expand: "panel.projectExpand",
  restore: "panel.projectRestore",
};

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
  const pathname = usePathname();
  const settings = pathname === "/app/settings";
  const t = useTranslations("shell");
  const isProject = pathname.startsWith("/app/projects");
  const controls = isProject ? (
    <PanelControls labels={projectLabels} />
  ) : (
    workspaceControls
  );
  const label = isProject ? t("panel.project") : workspaceTitle;
  const openerLabel = isProject ? t("panel.projectOpen") : t("panel.open");

  return (
    <div className="relative flex min-w-0 flex-1">
      {context}
      <main
        data-shell-region="work"
        data-work={settings ? undefined : "region"}
        className={`relative min-w-0 flex-1 ${settings ? "overflow-hidden" : "overflow-y-auto"}`}
      >
        {children}
        {!settings && <PanelOpenTrigger label={openerLabel} />}
      </main>
      {settings ? (
        panel
      ) : (
        <SidePanel scope="workspace" label={label} controls={controls}>
          {panel}
        </SidePanel>
      )}
    </div>
  );
}
