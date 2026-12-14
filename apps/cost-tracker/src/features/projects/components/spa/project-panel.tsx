"use client";
import { useTranslations } from "@greendex/i18n/client";
import { useSearchParams } from "next/navigation";
import { use, useEffect, useRef } from "react";

import { HostPeople } from "@/features/participations/components/spa/host-people";
import { LoadError } from "@/features/participations/components/spa/panel-controls";
import { PartnerPeople } from "@/features/participations/components/spa/partner-people";
import { useProject } from "@/features/participations/components/spa/workspace-data";
import { Partners } from "@/features/partnerships/components/spa/project-partners";
import { openWorkPanel } from "@/features/shell/components/panel-controls";
import { Count } from "@/ui-sdk/data-value";
import {
  UnderlineTabs,
  UnderlineTabsList,
  UnderlineTabsPanel,
  UnderlineTabsTab,
} from "@/ui-sdk/underline-tabs";

import { ProjectManagementLabel } from "./project-management-label";
import { ProjectPanelSkeleton } from "./project-panel-skeleton";

function TabCount({ value }: { value: number }) {
  return (
    <span
      data-count={value}
      className="inline-flex min-w-5 shrink-0 justify-center rounded-full bg-muted px-1.5 py-0.5"
    >
      <Count value={value} />
    </span>
  );
}

export function ProjectPanel({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const t = useTranslations("projects");
  const query = useProject(id);
  const requested = useSearchParams().get("panel") === "people";
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (requested && root.current) openWorkPanel(root.current);
  }, [requested, id]);
  const project = query?.data;
  return (
    <div
      ref={root}
      data-project-panel=""
      className="mx-auto max-w-3xl text-sm wrap-anywhere"
    >
      {query?.isError ? (
        <LoadError query={query} />
      ) : !project ? (
        <ProjectPanelSkeleton />
      ) : (
        <UnderlineTabs key={id} defaultValue="people" data-testid="project-panel">
          <h3 className="pb-2 text-base font-semibold tracking-tight">
            {project.name}
          </h3>
          {project.archived && (
            <p className="pb-2 text-xs text-muted-foreground">
              {t("workspace.archiveReadOnly")}
            </p>
          )}
          <UnderlineTabsList
            aria-label={project.name}
            className="mb-4 [&>button]:inline-flex [&>button]:min-w-0 [&>button]:items-center [&>button]:justify-center [&>button]:gap-1.5 [&>button]:px-2 [&>button]:text-xs [&>button]:whitespace-normal"
          >
            <UnderlineTabsTab
              value="people"
              data-project-tab="people"
              data-testid="people-tab"
            >
              {t(
                project.relationship === "hosted"
                  ? "panel.participants"
                  : "panel.participations",
              )}
              <TabCount value={project.participantCount} />
            </UnderlineTabsTab>
            <UnderlineTabsTab
              data-project-tab="manage"
              value="manage"
              data-testid="manage-tab"
            >
              <ProjectManagementLabel
                hosted={project.relationship === "hosted"}
              />
              {project.relationship === "hosted" && (
                <TabCount value={project.partnerOrganizations.length} />
              )}
            </UnderlineTabsTab>
          </UnderlineTabsList>
          <UnderlineTabsPanel value="people" className="space-y-4">
            {project.relationship === "hosted" ? (
              <HostPeople project={project} />
            ) : (
              <PartnerPeople project={project} manage={false} />
            )}
          </UnderlineTabsPanel>
          <UnderlineTabsPanel value="manage" className="space-y-3">
            {project.relationship === "hosted" ? (
              <Partners project={project} />
            ) : (
              <PartnerPeople project={project} manage />
            )}
          </UnderlineTabsPanel>
        </UnderlineTabs>
      )}
    </div>
  );
}
