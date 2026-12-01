"use client";

import { useTranslations } from "@greendex/i18n/client";

import {
  CardLoading,
  LoadingRegion,
  ProtectedPageHeaderLoading,
} from "@/components/loading-skeletons";
import { ProtectedPageFrame } from "@/components/protected-page-layout";
import { Skeleton } from "@/components/ui/skeleton";

export function PartnershipParticipantsSkeleton() {
  const t = useTranslations("participations.loading");
  return (
    <LoadingRegion label={t("projectParticipations")}>
      <div className="flex flex-col gap-6">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
        <ParticipantGridSkeleton />
      </div>
    </LoadingRegion>
  );
}

export function ParticipantDetailsBodySkeleton() {
  const t = useTranslations("participations.loading");
  return (
    <LoadingRegion label={t("details")}>
      <div className="flex flex-col gap-6">
        <CardLoading rows={2} />
        <CardLoading rows={1} />
      </div>
    </LoadingRegion>
  );
}

export function ParticipantDetailsSkeleton() {
  return (
    <ProtectedPageFrame header={<ProtectedPageHeaderLoading />}>
      <ParticipantDetailsBodySkeleton />
    </ProtectedPageFrame>
  );
}

export function ParticipantGridSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="grid grid-cols-1 gap-4 @2xl/content:grid-cols-2 @5xl/content:grid-cols-3"
    >
      {Array.from({ length: 3 }, (_, index) => (
        <CardLoading key={index} rows={2} />
      ))}
    </div>
  );
}

export function HostedParticipantsSkeleton() {
  const t = useTranslations("participations.loading");
  return (
    <LoadingRegion label={t("report")}>
      <div className="flex flex-col gap-6">
        <Skeleton className="h-12 w-full" />
        <ParticipantGridSkeleton />
      </div>
    </LoadingRegion>
  );
}
