"use client";

import { useTranslations } from "@greendex/i18n/client";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { Suspense } from "react";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { OrganizationDashboardStats } from "@/features/organizations/components/organization-dashboard-stats";
import { TeamTableSkeleton } from "@/features/organizations/components/users-table";
import { ORGANIZATION_ICONS } from "@/features/organizations/organization-icons";
import { ParticipantsTable } from "@/features/participants/components/participants-table";
import { ProjectsTab } from "@/features/projects/components/dashboard/projects-tab";
import { PROJECT_ICONS } from "@/features/projects/components/project-icons";

const organizationTabs = ["dashboard", "projects", "participants"] as const;

export function OrganizationDashboard({
  organizationId,
  canViewOrganizationData,
}: {
  organizationId: string;
  canViewOrganizationData: boolean;
}) {
  const t = useTranslations("organization");
  const [activeTab, setActiveTab] = useQueryState(
    "tab",
    parseAsStringLiteral(organizationTabs).withDefault("dashboard"),
  );
  const visibleTab = canViewOrganizationData ? activeTab : "projects";

  return (
    <Tabs
      data-testid="organization-dashboard"
      className="w-full gap-6"
      onValueChange={(tab) => {
        const requestedTab = parseAsStringLiteral(organizationTabs).parse(tab);
        if (
          requestedTab &&
          (canViewOrganizationData || requestedTab === "projects")
        )
          void setActiveTab(requestedTab);
      }}
      value={visibleTab}
    >
      <TabsList
        className={
          canViewOrganizationData ? "grid w-full grid-cols-3" : "grid w-full"
        }
      >
        {canViewOrganizationData && (
          <TabsTrigger variant="secondary" value="dashboard">
            <ORGANIZATION_ICONS.statistics className="size-4" />
            <p className="truncate">{t("dashboard.tabs.statistics")}</p>
          </TabsTrigger>
        )}
        <TabsTrigger variant="secondary" value="projects">
          <PROJECT_ICONS.projects className="size-4" />
          <p className="truncate">{t("dashboard.tabs.projects")}</p>
        </TabsTrigger>
        {canViewOrganizationData && (
          <TabsTrigger variant="secondary" value="participants">
            <PROJECT_ICONS.participants className="size-4" />
            <p className="truncate">{t("dashboard.tabs.participants")}</p>
          </TabsTrigger>
        )}
      </TabsList>

      {canViewOrganizationData && (
        <TabsContent value="dashboard">
          <Suspense fallback={<div>{t("dashboard.tabs.loading-stats")}</div>}>
            <OrganizationDashboardStats organizationId={organizationId} />
          </Suspense>
        </TabsContent>
      )}

      <TabsContent value="projects">
        <Suspense fallback={<div>{t("dashboard.tabs.loading-projects")}</div>}>
          <ProjectsTab />
        </Suspense>
      </TabsContent>

      {canViewOrganizationData && (
        <TabsContent value="participants">
          <Suspense fallback={<TeamTableSkeleton />}>
            <ParticipantsTable organizationId={organizationId} />
          </Suspense>
        </TabsContent>
      )}
    </Tabs>
  );
}
