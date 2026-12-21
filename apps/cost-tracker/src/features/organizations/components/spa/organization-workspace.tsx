"use client";

import { useTranslations } from "@greendex/i18n/client";
import { useState } from "react";

import { OrganizationOverview } from "@/features/organizations/components/spa/organization-overview";
import { OrganizationOverviewShapeSkeleton } from "@/features/organizations/components/spa/organization-overview-skeleton";
import { OrganizationSwitcher } from "@/features/organizations/components/spa/organization-switcher";
import { OrganizationTeam } from "@/features/organizations/components/spa/organization-team";
import { OrganizationTeamShapeSkeleton } from "@/features/organizations/components/spa/organization-team-skeleton";
import type { OrganizationMembershipSummary } from "@/features/organizations/types";
import { useHydrated } from "@/lib/use-hydrated";
import { AsyncRegion } from "@/ui-sdk/async-region";
import {
  UnderlineTabs,
  UnderlineTabsList,
  UnderlineTabsPanel,
  UnderlineTabsTab,
} from "@/ui-sdk/underline-tabs";

type Section = "overview" | "team";

export function OrganizationWorkspace({
  activeOrganizationId,
  membershipRole,
  organizations,
}: {
  activeOrganizationId: string;
  membershipRole: string | undefined;
  organizations: OrganizationMembershipSummary[];
}) {
  const t = useTranslations("organizations");
  const hydrated = useHydrated();
  const [section, setSection] = useState<Section>("overview");

  return (
    <div
      data-testid="spa-organization"
      className="@container/work h-full overflow-y-auto"
    >
      <div className="mx-auto grid w-full max-w-5xl gap-8 px-4 py-8">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 flex-1 basis-56 flex-col gap-2">
            <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              {t("page.title")}
            </h1>
            <p className="max-w-4xl text-sm/6 text-muted-foreground">
              {t(
                section === "overview"
                  ? "page.overviewDescription"
                  : "page.teamDescription",
              )}
            </p>
          </div>
          <OrganizationSwitcher
            activeOrganizationId={activeOrganizationId}
            organizations={organizations}
          />
        </header>

        <UnderlineTabs
          className="min-w-0"
          value={section}
          onValueChange={(value) => {
            if (value === "overview" || value === "team") setSection(value);
          }}
        >
          <UnderlineTabsList
            aria-label={t("page.sections")}
            className="mb-5"
            scrollable
          >
            <UnderlineTabsTab
              value="overview"
              disabled={!hydrated}
              data-testid="spa-organization-tab-overview"
              className="min-h-10 shrink-0 px-3 whitespace-nowrap"
            >
              {t("page.overviewTitle")}
            </UnderlineTabsTab>
            <UnderlineTabsTab
              value="team"
              disabled={!hydrated}
              data-testid="spa-organization-tab-team"
              className="min-h-10 shrink-0 px-3 whitespace-nowrap"
            >
              {t("page.teamTitle")}
            </UnderlineTabsTab>
          </UnderlineTabsList>
          <UnderlineTabsPanel value="overview">
            {section === "overview" && (
              <AsyncRegion fallback={<OrganizationOverviewShapeSkeleton />}>
                <OrganizationOverview
                  activeOrganizationId={activeOrganizationId}
                />
              </AsyncRegion>
            )}
          </UnderlineTabsPanel>
          <UnderlineTabsPanel value="team">
            {section === "team" && (
              <AsyncRegion fallback={<OrganizationTeamShapeSkeleton />}>
                <OrganizationTeam
                  activeOrganizationId={activeOrganizationId}
                  membershipRole={membershipRole}
                />
              </AsyncRegion>
            )}
          </UnderlineTabsPanel>
        </UnderlineTabs>
      </div>
    </div>
  );
}
