"use client";
import { useTranslations } from "@greendex/i18n/client";
import { useSearchParams } from "next/navigation";
import { use, useEffect, useRef, useState } from "react";

import { LoadError } from "@/features/participations/components/spa/panel-controls";
import { useProject } from "@/features/participations/components/spa/workspace-data";
import { openWorkPanel } from "@/features/shell/components/panel-controls";
import {
  resolvePanels,
  resolvePanelSelection,
} from "@/features/shell/panel-registry";
import {
  readBrowserPreference,
  writePreference,
} from "@/lib/ui-preferences/browser";
import { panelSelectionPreference } from "@/lib/ui-preferences/definitions";
import { Count } from "@/ui-sdk/data-value";
import {
  UnderlineTabs,
  UnderlineTabsList,
  UnderlineTabsPanel,
  UnderlineTabsTab,
} from "@/ui-sdk/underline-tabs";

import {
  ProjectPanelSkeleton,
  projectTabListClass,
} from "./project-panel-skeleton";

const preference = panelSelectionPreference("project");

export function ProjectPanel({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <ProjectPanelForRecord key={id} id={id} />;
}

function ProjectPanelForRecord({ id }: { id: string }) {
  const t = useTranslations("projects");
  const query = useProject(id);
  const requestedParam = useSearchParams().get("panel");
  const requested =
    requestedParam === "people" || requestedParam === "claim"
      ? requestedParam
      : null;
  const root = useRef<HTMLDivElement>(null);
  const project = query?.data;
  const panels = resolvePanels("project", project);
  const [selected, setSelected] = useState<string | null>(() =>
    resolvePanelSelection(panels, requested ?? readBrowserPreference(preference)),
  );
  useEffect(() => {
    // Re-read the browser cookie when a cached route is reactivated.
    // oxlint-disable-next-line react/set-state-in-effect -- synchronize external preference on navigation
    setSelected(
      resolvePanelSelection(
        resolvePanels(
          "project",
          project?.relationship
            ? { relationship: project.relationship }
            : undefined,
        ),
        requested ?? readBrowserPreference(preference),
      ),
    );
    if (requested && root.current) openWorkPanel(root.current);
  }, [requested, id, project?.relationship]);
  return (
    <div
      ref={root}
      data-project-panel=""
      data-project-id={project?.id}
      className="mx-auto max-w-3xl text-sm wrap-anywhere"
    >
      {query?.isLoadingError ? (
        <LoadError query={query} />
      ) : !project ? (
        <ProjectPanelSkeleton />
      ) : (
        <UnderlineTabs
          value={resolvePanelSelection(panels, selected ?? undefined)}
          onValueChange={(value) => {
            if (!value || !panels.some((panel) => panel.id === value)) return;
            setSelected(value);
            writePreference(preference, value);
            if (requested === "claim") {
              const url = new URL(window.location.href);
              url.searchParams.delete("panel");
              window.history.replaceState(null, "", url);
            }
          }}
          data-testid="project-panel"
        >
          <UnderlineTabsList
            aria-label={project.name}
            className={`${projectTabListClass} [&>button]:inline-flex [&>button]:min-w-0 [&>button]:items-center [&>button]:justify-center [&>button]:gap-1.5 [&>button]:px-2 [&>button]:text-xs [&>button]:whitespace-normal`}
          >
            {panels.map((panel) => {
              const label = panel.label(project);
              return (
                <UnderlineTabsTab
                  key={panel.id}
                  value={panel.id}
                  data-project-tab={panel.id}
                  data-testid={`${panel.id}-tab`}
                >
                  {label.icon}
                  {t(label.key)}
                  {label.count !== undefined && (
                    <span
                      data-count={label.count}
                      className="inline-flex min-w-5 shrink-0 justify-center rounded-full bg-muted px-1.5 py-0.5"
                    >
                      <Count value={label.count} />
                    </span>
                  )}
                </UnderlineTabsTab>
              );
            })}
          </UnderlineTabsList>
          {project.archived && (
            <p
              data-testid="project-archive-notice"
              className="pb-2 text-xs text-muted-foreground"
            >
              {t("workspace.archiveReadOnly")}
            </p>
          )}
          {panels.map((panel) => (
            <UnderlineTabsPanel
              key={panel.id}
              value={panel.id}
              className={panel.panelClassName}
            >
              {panel.render(project)}
            </UnderlineTabsPanel>
          ))}
          {query?.isRefetchError && <LoadError query={query} />}
        </UnderlineTabs>
      )}
    </div>
  );
}
