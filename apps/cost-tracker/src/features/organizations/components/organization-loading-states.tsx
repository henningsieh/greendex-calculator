"use client";

import { useTranslations } from "@greendex/i18n/client";

import {
  CardLoading,
  ProtectedPageHeaderLoading,
  LoadingRegion,
} from "@/components/loading-skeletons";
import { ProtectedPageFrame } from "@/components/protected-page-layout";

export function OrganizationPageSkeleton() {
  return (
    <ProtectedPageFrame header={<ProtectedPageHeaderLoading />}>
      <OrganizationSectionSkeleton />
    </ProtectedPageFrame>
  );
}

export function OrganizationSectionSkeleton() {
  const t = useTranslations("organizations.loading");
  return (
    <LoadingRegion label={t("label")}>
      <div className="flex flex-col gap-8">
        <CardLoading rows={2} />
        <CardLoading />
      </div>
    </LoadingRegion>
  );
}
