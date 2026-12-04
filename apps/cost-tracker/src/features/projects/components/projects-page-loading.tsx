"use client";

import { useTranslations } from "@greendex/i18n/client";

import {
  LoadingRegion,
  ProtectedRouteHeaderLoading,
} from "@/components/loading-skeletons";
import { ProtectedPageFrame } from "@/components/protected-page-layout";
import { ProjectListLoadingContent } from "@/features/projects/components/project-list-loading";

/**
 * Route fallback for `projects/loading.tsx`: the header sketch and the list
 * section exactly as the page shell renders them.
 */
export function ProjectsPageLoading() {
  const t = useTranslations("projects.loading");
  return (
    <LoadingRegion label={t("projects")}>
      <ProtectedPageFrame
        header={
          <ProtectedRouteHeaderLoading breadcrumbSegments={0} actionCount={1} />
        }
      >
        <ProjectListLoadingContent />
      </ProtectedPageFrame>
    </LoadingRegion>
  );
}
