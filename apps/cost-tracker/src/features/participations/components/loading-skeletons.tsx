"use client";

import { useTranslations } from "@greendex/i18n/client";

import { BadgeSkeleton } from "@/components/badge-skeleton";
import {
  LoadingRegion,
  ProtectedRouteHeaderLoading,
} from "@/components/loading-skeletons";
import { ProtectedPageFrame } from "@/components/protected-page-layout";
import {
  SectionTabs,
  SectionTabsContent,
  SectionTabsSkeleton,
} from "@/components/section-tabs";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ParticipantCard } from "@/features/participations/components/participant-card";

/**
 * Mirrors `ParticipationProjectHeader` block for block: the same `Card`
 * frame, `CardHeader` title (`h-6`, like `text-lg`), and the
 * `dl grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4` facts grid.
 * Each fact keeps its real wrapper (`relative min-w-0 pl-6` for the dated
 * and located facts) with a `text-xs` label bar (`h-4`) and a `text-sm`
 * value bar (`h-5`), so the grid keeps its resolved height. The metrics
 * strip (when present) keeps its `border-t pt-5` row with two `h-5` bars.
 */
export function ParticipationProjectHeaderLoading({
  facts = 4,
  metrics = 0,
}: {
  facts?: number;
  metrics?: number;
} = {}) {
  return (
    <Card data-testid="participation-project-header" aria-hidden="true">
      <CardHeader>
        <Skeleton
          className="h-6 w-56 max-w-full"
          data-testid="loading-skeleton"
        />
      </CardHeader>
      <CardContent>
        <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: facts }, (_, index) => (
            <div
              key={index}
              className={index < 2 ? "relative min-w-0 pl-6" : "min-w-0"}
            >
              {index < 2 && (
                <Skeleton
                  className="absolute top-0 left-0 size-4"
                  data-testid="loading-skeleton"
                />
              )}
              <Skeleton
                className="h-4 w-20 max-w-full"
                data-testid="loading-skeleton"
              />
              <Skeleton
                className="mt-1 h-5 w-full max-w-36"
                data-testid="loading-skeleton"
              />
            </div>
          ))}
        </div>
      </CardContent>
      {metrics > 0 && (
        <CardContent>
          <div className="flex flex-wrap items-end justify-between gap-4 border-t pt-5">
            <div className="flex flex-wrap gap-x-8 gap-y-3">
              {Array.from({ length: metrics }, (_, index) => (
                <div key={index}>
                  <Skeleton
                    className="h-4 w-20 max-w-full"
                    data-testid="loading-skeleton"
                  />
                  <Skeleton
                    className="mt-1 h-5 w-12 max-w-full"
                    data-testid="loading-skeleton"
                  />
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      )}
    </Card>
  );
}

/**
 * Body fallback for the hosted Participants page: the project header card
 * (partner, location, period, status + two metrics) followed by one
 * organization group. Each group keeps the real `space-y-4` frame with its
 * title row (`text-lg` title, `text-sm` country, three badges) and the
 * participant grid below.
 */
export function HostedParticipantsSkeleton() {
  const t = useTranslations("participations");
  return (
    <LoadingRegion label={t("loading.report")}>
      <div className="flex flex-col gap-6" aria-hidden="true">
        <ParticipationProjectHeaderLoading facts={4} metrics={2} />
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <Skeleton
                className="h-7 w-48 max-w-full"
                data-testid="loading-skeleton"
              />
              <Skeleton
                className="mt-1 h-5 w-32 max-w-full"
                data-testid="loading-skeleton"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <BadgeSkeleton
                variant="default"
                label={t("report.participantCount", { count: 0 })}
              />
              <BadgeSkeleton variant="secondary" label={t("report.completed")} />
              <BadgeSkeleton variant="secondary" label={t("report.pending")} />
            </div>
          </div>
          <ParticipantGridSkeleton />
        </section>
      </div>
    </LoadingRegion>
  );
}

/**
 * Body fallback for the Partner Participations page: the project header
 * card (host, no metrics) followed by the section-tab row the real
 * coordination renders. The tab row keeps the `line` geometry (`py-4`
 * triggers) so the tabs do not pop in late.
 */
export function PartnershipParticipantsSkeleton() {
  const t = useTranslations("participations");
  return (
    <LoadingRegion label={t("loading.projectParticipations")}>
      <div className="flex min-w-0 flex-col gap-6">
        <ParticipationProjectHeaderLoading facts={3} metrics={0} />
        <SectionTabs defaultValue="participations">
          <SectionTabsSkeleton
            tabs={[
              {
                value: "participations",
                label: t("surface.tabs.participations"),
                badge: <Badge variant="secondary">0</Badge>,
              },
              {
                value: "invitations",
                label: t("surface.tabs.invitations"),
                badge: <Badge variant="secondary">0</Badge>,
              },
              {
                value: "organizers",
                label: t("surface.tabs.organizers"),
                badge: <Badge variant="secondary">0</Badge>,
              },
              {
                value: "duplicates",
                label: t("surface.tabs.duplicates"),
              },
            ]}
          />
          <SectionTabsContent value="participations">
            <ParticipantGridSkeleton />
          </SectionTabsContent>
        </SectionTabs>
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

/**
 * Participant grid on the real `ParticipantCard` frame (ember, `gap-0`),
 * so header inset, detail grid and spacing match the resolved cards.
 * Name length, badge text and field values stay sketched.
 */
export function ParticipantGridSkeleton() {
  const t = useTranslations("participations");
  return (
    <div
      aria-hidden="true"
      className="grid grid-cols-1 gap-4 @2xl/content:grid-cols-2 @4xl/content:grid-cols-3"
    >
      {Array.from({ length: 3 }, (_, index) => (
        <ParticipantCard
          key={index}
          name={<Skeleton className="h-7 w-2/3" data-testid="loading-skeleton" />}
          status={
            <BadgeSkeleton
              variant="secondary"
              label={t("report.agreementCompleted")}
            />
          }
          fields={[0, 1].map((_row) => ({
            label: (
              <Skeleton className="h-4 w-16" data-testid="loading-skeleton" />
            ),
            value: (
              <Skeleton
                className="ml-auto h-4 w-full max-w-36"
                data-testid="loading-skeleton"
              />
            ),
          }))}
        />
      ))}
    </div>
  );
}
