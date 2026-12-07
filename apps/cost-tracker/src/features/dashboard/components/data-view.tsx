"use client";

import { useTranslations } from "@greendex/i18n/client";
import { useQuery } from "@tanstack/react-query";

import {
  UnderlineTabs,
  UnderlineTabsList,
  UnderlineTabsPanel,
  UnderlineTabsTab,
} from "@/components/ui-sdk/underline-tabs";
import { ErrorState } from "@/features/dashboard/components/error-state";
import { LoadingState } from "@/features/dashboard/components/loading-state";
import { ProjectTable } from "@/features/dashboard/components/project-table";
import { Readiness } from "@/features/dashboard/components/readiness";
import { Stats } from "@/features/dashboard/components/stats";
import { StatusDonut } from "@/features/dashboard/components/status-donut";
import { orpcQuery } from "@/lib/orpc/orpc";

// Single client boundary for this sketch: owns the hosted-projects query and
// switches between loading, error, and data. Everything below takes props.
export function DataView() {
  const t = useTranslations("projects.dashboard");
  const hosted = useQuery(
    orpcQuery.projects.listHosted.queryOptions({
      input: { pageSize: 25 },
      meta: { costTrackerORPC: true },
    }),
  );

  if (hosted.isPending) return <LoadingState />;

  if (hosted.isError) {
    return (
      <ErrorState
        onRetry={function () {
          void hosted.refetch();
        }}
      />
    );
  }

  const rows = hosted.data.rows;
  const total = hosted.data.metrics.whole.projectCount;
  const openCount = rows.filter(function (row) {
    return row.status === "open";
  }).length;
  const readyCount = rows.filter(function (row) {
    return row.status === "ready";
  }).length;
  const archivedCount = rows.filter(function (row) {
    return row.status === "archived";
  }).length;

  return (
    <>
      <Stats
        total={total}
        open={openCount}
        ready={readyCount}
        shown={rows.length}
      />
      <UnderlineTabs defaultValue="overview">
        <UnderlineTabsList aria-label={t("views")} data-testid="spa-tabs">
          <UnderlineTabsTab value="overview" data-testid="spa-tab-overview">
            {t("overview")}
          </UnderlineTabsTab>
          <UnderlineTabsTab value="projects" data-testid="spa-tab-projects">
            {t("projects")}
          </UnderlineTabsTab>
        </UnderlineTabsList>
        <UnderlineTabsPanel value="overview" data-testid="spa-panel-overview">
          <div className="grid gap-4 lg:grid-cols-2">
            <StatusDonut
              open={openCount}
              ready={readyCount}
              archived={archivedCount}
            />
            <Readiness ready={readyCount} loaded={rows.length} />
          </div>
        </UnderlineTabsPanel>
        <UnderlineTabsPanel value="projects" data-testid="spa-panel-projects">
          <ProjectTable rows={rows} />
        </UnderlineTabsPanel>
      </UnderlineTabs>
      <p className="text-xs text-muted-foreground">
        {t("footer", { shown: rows.length, total })}
      </p>
    </>
  );
}
