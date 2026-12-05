"use client";

import { useTranslations } from "@greendex/i18n/client";

import { LoadingRegion } from "@/components/loading-skeletons";
import { ProjectListFiltersLoading } from "@/features/projects/components/project-list-filters-loading";
import { ProjectScopeTabsLoading } from "@/features/projects/components/project-scope-tabs-loading";

export function ProjectListLoadingContent() {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <ProjectScopeTabsLoading />
      <ProjectListFiltersLoading />
    </div>
  );
}

/** Section fallback for the inner Suspense boundary on the Projects page. */
export function ProjectListLoading() {
  const t = useTranslations("projects.loading");
  return (
    <LoadingRegion label={t("list")}>
      <ProjectListLoadingContent />
    </LoadingRegion>
  );
}
