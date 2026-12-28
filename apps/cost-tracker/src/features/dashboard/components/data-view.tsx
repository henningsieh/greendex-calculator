"use client";

import { useTranslations } from "@greendex/i18n/client";

import { ProjectTable } from "@/features/dashboard/components/project-table";
import { Readiness } from "@/features/dashboard/components/readiness";
import { Stats } from "@/features/dashboard/components/stats";
import { StatusDonut } from "@/features/dashboard/components/status-donut";
import type { DashboardData } from "@/features/dashboard/types";
import {
  UnderlineTabs,
  UnderlineTabsList,
  UnderlineTabsPanel,
  UnderlineTabsTab,
} from "@/ui-sdk/underline-tabs";

/**
 * The figures and the two views over them. It receives everything it renders:
 * the read happened on the server, so there is no second loading phase here.
 */
export function DataView({ data }: { data: DashboardData }) {
  const t = useTranslations("projects.dashboard");

  const hosted = data.hosted;
  const partner = data.partner;
  const rows = hosted?.rows ?? [];
  const openCount = rows.filter(function (row) {
    return row.status === "open";
  }).length;
  const readyCount = rows.filter(function (row) {
    return row.status === "ready";
  }).length;
  const archivedCount = rows.filter(function (row) {
    return row.status === "archived";
  }).length;
  const partnerOpenCount = partner
    ? partner.rows.filter(function (row) {
        return row.status === "open";
      }).length
    : null;

  return (
    <>
      <Stats
        hostedTotal={hosted ? hosted.metrics.whole.projectCount : null}
        hostedOpen={hosted ? openCount : null}
        hostedReady={hosted ? readyCount : null}
        partnerTotal={partner ? partner.metrics.whole.projectCount : null}
        partnerOpen={partnerOpenCount}
        claimsToReview={data.claimsToReview}
      />
      {hosted && (
        <>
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
              <div className="grid h-56.5 gap-4 lg:grid-cols-2">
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
          <p
            data-testid="spa-dashboard-footer"
            className="text-xs text-muted-foreground"
          >
            {t("footer", {
              shown: rows.length,
              total: hosted.metrics.whole.projectCount,
            })}
          </p>
        </>
      )}
    </>
  );
}
