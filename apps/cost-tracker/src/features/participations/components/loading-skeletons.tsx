"use client";

import { useTranslations } from "@greendex/i18n/client";

import { BadgeSkeleton } from "@/components/badge-skeleton";
import {
  LoadingRegion,
  ProtectedRouteHeaderLoading,
} from "@/components/loading-skeletons";
import { ProtectedPageFrame } from "@/components/protected-page-layout";
import { SectionTabsContent } from "@/components/section-tabs";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { FieldLineSkeleton } from "@/features/participations/components/field-line-skeleton";
import { HostedParticipantGroup } from "@/features/participations/components/hosted-participant-group";
import {
  HostedProjectHeader,
  type HostedProjectContext,
} from "@/features/participations/components/hosted-project-header";
import {
  hasJoinedParticipantFilters,
  JoinedParticipantFilters,
} from "@/features/participations/components/joined-participant-filters";
import {
  EmptyJoinedParticipants,
  JoinedParticipantCard,
  JoinedParticipantsSection,
} from "@/features/participations/components/joined-participants-presentation";
import {
  ParticipantCard,
  ParticipantGrid,
} from "@/features/participations/components/participant-card";
import { ParticipationTabs } from "@/features/participations/components/participation-tabs";
import {
  PartnerParticipationProjectHeader,
  type PartnerParticipationProject,
} from "@/features/participations/components/partner-participation-project-header";

export function HostedParticipantsSkeleton({
  project,
}: {
  project?: HostedProjectContext;
}) {
  const t = useTranslations("participations");
  return (
    <LoadingRegion label={t("loading.report")}>
      <div className="flex flex-col gap-6">
        <HostedProjectHeader project={project} />
        <HostedParticipantGroup testId="report-organization-loading">
          <ParticipantGridSkeleton />
        </HostedParticipantGroup>
      </div>
    </LoadingRegion>
  );
}

export function PartnershipParticipantsSkeleton({
  project,
}: {
  project?: PartnerParticipationProject;
}) {
  const t = useTranslations("participations");
  const count = project?.participantCount;
  return (
    <LoadingRegion label={t("loading.projectParticipations")}>
      <div className="min-w-0">
        <PartnerParticipationProjectHeader project={project} />
        <ParticipationTabs
          value="participations"
          counts={{ participations: count }}
          pending
        >
          <SectionTabsContent value="participations" tabIndex={-1}>
            <JoinedParticipantsSection count={count} projectName={project?.name}>
              {hasJoinedParticipantFilters(count) && <JoinedParticipantFilters />}
              <ParticipantGrid
                label={count === 0 ? t("joined.title") : undefined}
              >
                {count === 0 ? (
                  <EmptyJoinedParticipants />
                ) : (
                  Array.from({ length: Math.min(count ?? 3, 3) }, (_, index) => (
                    <li key={index} inert>
                      <JoinedParticipantCard />
                    </li>
                  ))
                )}
              </ParticipantGrid>
            </JoinedParticipantsSection>
          </SectionTabsContent>
        </ParticipationTabs>
      </div>
    </LoadingRegion>
  );
}

/**
 * Mirrors `ParticipantDetails`: the same `section space-y-6` with two
 * `Card` frames. The first card keeps its title (`h-6`), description
 * (`h-4`), email line (`h-4`) and country row (`h-6` badge); the second
 * keeps its title, description and the correction control (`h-10`).
 */
export function ParticipantDetailsBodySkeleton() {
  const t = useTranslations("participations");
  return (
    <LoadingRegion label={t("loading.details")}>
      <section className="space-y-6" aria-hidden="true">
        <Card>
          <CardHeader>
            <Skeleton
              className="h-6 w-48 max-w-full"
              data-testid="loading-skeleton"
            />
            <Skeleton
              className="h-4 w-32 max-w-full"
              data-testid="loading-skeleton"
            />
          </CardHeader>
          <CardContent className="space-y-2">
            <Skeleton
              className="h-4 w-56 max-w-full"
              data-testid="loading-skeleton"
            />
            <Skeleton
              className="h-6 w-40 max-w-full"
              data-testid="loading-skeleton"
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <Skeleton
              className="h-6 w-40 max-w-full"
              data-testid="loading-skeleton"
            />
            <Skeleton
              className="h-4 w-full max-w-md"
              data-testid="loading-skeleton"
            />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-10 w-full" data-testid="loading-skeleton" />
          </CardContent>
        </Card>
      </section>
    </LoadingRegion>
  );
}

export function ParticipantDetailsSkeleton() {
  return (
    <ProtectedPageFrame
      header={
        <ProtectedRouteHeaderLoading breadcrumbSegments={2} actionCount={0} />
      }
    >
      <ParticipantDetailsBodySkeleton />
    </ProtectedPageFrame>
  );
}

function ParticipantGridSkeleton() {
  const t = useTranslations("participations");
  return (
    <ParticipantGrid>
      {Array.from({ length: 3 }, (_, index) => (
        <li key={index}>
          <ParticipantCard
            name={<FieldLineSkeleton className="w-2/3" />}
            status={
              <BadgeSkeleton
                variant="secondary"
                label={t("report.agreementCompleted")}
              />
            }
            fields={[
              {
                label: t("report.email"),
                value: <FieldLineSkeleton className="w-32" />,
              },
              {
                label: t("report.countryHeader"),
                value: <FieldLineSkeleton className="w-20" />,
              },
            ]}
          />
        </li>
      ))}
    </ParticipantGrid>
  );
}
