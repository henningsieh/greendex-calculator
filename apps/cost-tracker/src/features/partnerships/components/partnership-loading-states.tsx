"use client";

import { useTranslations } from "@greendex/i18n/client";

import {
  LoadingRegion,
  ProtectedRouteHeaderLoading,
} from "@/components/loading-skeletons";
import { ProtectedPageFrame } from "@/components/protected-page-layout";

export function PartnerOrganizationsSkeleton() {
  return (
    <ProtectedPageFrame
      header={
        <ProtectedRouteHeaderLoading breadcrumbSegments={0} actionCount={2} />
      }
    >
      <ProjectPartnershipsLoading />
    </ProtectedPageFrame>
  );
}

export function ProjectPartnershipsLoading() {
  const t = useTranslations("partnerships");

  return (
    <div data-testid="partnerships-results-loading">
      <LoadingRegion label={t("loading.projectPartnerships")}>
        {null}
      </LoadingRegion>
    </div>
  );
}
