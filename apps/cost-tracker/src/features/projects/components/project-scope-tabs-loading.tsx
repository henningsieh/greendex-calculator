"use client";

import { useTranslations } from "@greendex/i18n/client";

import {
  SectionTabs,
  SectionTabsRow,
  SectionTabsSkeleton,
} from "@/components/section-tabs";
import { ProjectListMetricsLoading } from "@/features/projects/components/project-list-metrics-loading";

/**
 * Scope tabs plus metrics.
 *
 * Tab widths are driven by translated copy ("Hosted Projects", "Gehostete
 * Projekte", ...), which is static — it does not depend on the query. So the
 * skeleton does not guess a bar width: each trigger keeps its real label,
 * rendered invisible, and a skeleton bar is painted over it. The tab row is
 * therefore exactly as wide as the resolved tabs in every locale, and the
 * metrics that sit beside it never shift.
 */
export function ProjectScopeTabsLoading({
  showMetrics = true,
}: {
  showMetrics?: boolean;
}) {
  const t = useTranslations("projects.list");
  return (
    <SectionTabsRow>
      <SectionTabs defaultValue="hosted">
        <SectionTabsSkeleton
          tabs={[
            { value: "hosted", label: t("hosted") },
            { value: "partner", label: t("partner") },
          ]}
        />
      </SectionTabs>
      {showMetrics ? <ProjectListMetricsLoading /> : null}
    </SectionTabsRow>
  );
}
