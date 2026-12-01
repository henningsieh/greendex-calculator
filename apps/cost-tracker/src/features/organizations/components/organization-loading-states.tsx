"use client";

import { useTranslations } from "@greendex/i18n/client";

import {
  CardLoading,
  ProtectedPageHeaderLoading,
  LoadingRegion,
} from "@/components/loading-skeletons";
import { ProtectedPageLayout } from "@/components/protected-page-layout";

export function OrganizationPageSkeleton() {
  const t = useTranslations("organizations.loading");
  return (
    <LoadingRegion label={t("label")}>
      <ProtectedPageLayout header={<ProtectedPageHeaderLoading />}>
        <div className="flex flex-col gap-8">
          <CardLoading rows={2} />
          <CardLoading />
        </div>
      </ProtectedPageLayout>
    </LoadingRegion>
  );
}
