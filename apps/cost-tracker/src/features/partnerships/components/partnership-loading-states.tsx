"use client";

import { useTranslations } from "@greendex/i18n/client";

import {
  CardLoading,
  ProtectedPageHeaderLoading,
  LoadingRegion,
} from "@/components/loading-skeletons";
import { ProtectedPageLayout } from "@/components/protected-page-layout";
import { Skeleton } from "@/components/ui/skeleton";

export function PartnerOrganizationsSkeleton() {
  const t = useTranslations("partnerships.loading");
  return (
    <LoadingRegion label={t("partnerOrganizations")}>
      <ProtectedPageLayout header={<ProtectedPageHeaderLoading />}>
        <div className="grid gap-px rounded-2xl border p-px sm:grid-cols-2">
          {Array.from({ length: 4 }, (_, index) => (
            <div className="flex flex-col gap-5 p-6" key={index}>
              <Skeleton className="size-10" data-testid="loading-skeleton" />
              <Skeleton className="h-6 w-44" data-testid="loading-skeleton" />
              <Skeleton className="h-4 w-full" data-testid="loading-skeleton" />
            </div>
          ))}
        </div>
      </ProtectedPageLayout>
    </LoadingRegion>
  );
}

export function ProjectPartnershipsSkeleton() {
  const t = useTranslations("partnerships.loading");
  return (
    <LoadingRegion label={t("projectPartnerships")}>
      <div className="flex flex-col gap-4">
        <Skeleton className="h-8 w-72 max-w-full" />
        <CardLoading rows={1} />
        <CardLoading rows={1} />
        <CardLoading rows={1} />
      </div>
    </LoadingRegion>
  );
}
