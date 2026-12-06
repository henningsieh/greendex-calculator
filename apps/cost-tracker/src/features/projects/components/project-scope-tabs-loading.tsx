"use client";

import { useTranslations } from "@greendex/i18n/client";

import {
  SectionTabs,
  SectionTabsRow,
  SectionTabsSkeleton,
} from "@/components/section-tabs";

export function ProjectScopeTabsLoading() {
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
    </SectionTabsRow>
  );
}
