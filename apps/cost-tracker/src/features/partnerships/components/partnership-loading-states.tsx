"use client";

import { useTranslations } from "@greendex/i18n/client";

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
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Full-page fallback for `/partners`. Uses the shared route header skeleton
 * (breadcrumb + header with two actions: the assign/create opener and the
 * guide) so the header does not jump when the real breadcrumb streams in.
 */
export function PartnerOrganizationsSkeleton() {
  const t = useTranslations("partnerships");
  return (
    <LoadingRegion label={t("loading.partnerOrganizations")}>
      <ProtectedPageFrame
        header={
          <ProtectedRouteHeaderLoading breadcrumbSegments={0} actionCount={2} />
        }
      >
        <PartnerOrganizationsBodyContent />
      </ProtectedPageFrame>
    </LoadingRegion>
  );
}

/**
 * Inner fallback for the partnerships register inside the mounted tabs
 * (`ProjectPartnershipSection`): the manager section only, no tab row.
 * The tabs stay mounted above, so repeating them here would double the row.
 */
export function ProjectPartnershipsSkeleton() {
  const t = useTranslations("partnerships");
  return (
    <LoadingRegion label={t("loading.projectPartnerships")}>
      <div className="flex min-w-0 flex-col gap-4" aria-hidden="true">
        <ProjectPartnershipManagerContent />
      </div>
    </LoadingRegion>
  );
}

/**
 * Body fallback for `PartnerOrganizationsPage`: the same section-tab row
 * the real page renders (`line` variant, `py-4` triggers) with the
 * partnerships manager below. Tabs are part of the loading body, so the
 * tab row does not pop in late when the section resolves.
 */
export function PartnerOrganizationsBodySkeleton() {
  const t = useTranslations("partnerships");
  return (
    <LoadingRegion label={t("loading.projectPartnerships")}>
      <PartnerOrganizationsBodyContent />
    </LoadingRegion>
  );
}

function PartnerOrganizationsBodyContent() {
  const t = useTranslations("partnerships");
  return (
    <SectionTabs defaultValue="partnerships">
      <SectionTabsSkeleton
        tabs={[
          {
            value: "partnerships",
            label: t("partnerOrganizations.tabs.partnerships"),
          },
          {
            value: "invitations",
            label: t("partnerOrganizations.tabs.invitations"),
          },
        ]}
      />
      <SectionTabsContent value="partnerships">
        <div className="pt-10">
          <ProjectPartnershipManagerContent />
        </div>
      </SectionTabsContent>
    </SectionTabs>
  );
}

/**
 * Mirrors `ProjectPartnershipManager` with data: the `text-2xl` section
 * title row with its search field (`h-10`, `sm:w-64`), then the
 * `grid gap-4 lg:grid-cols-2` register. Each card keeps the real `Card`
 * frame: a header row (icon `size-4`, title `h-5`, pill badge `h-7`) and
 * two `flex items-start gap-3` rows (icon + name + date + menu trigger).
 */
function ProjectPartnershipManagerContent() {
  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Skeleton
            className="h-8 w-56 max-w-full"
            data-testid="loading-skeleton"
          />
          <Skeleton
            className="mt-1 h-4 w-72 max-w-full"
            data-testid="loading-skeleton"
          />
        </div>
        <div className="grid gap-2">
          <Skeleton
            className="h-10 w-full sm:w-64"
            data-testid="loading-skeleton"
          />
        </div>
      </div>
      <ul className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 2 }, (_, group) => (
          <li key={group}>
            <Card>
              <CardHeader>
                <div className="flex min-w-0 items-center gap-3">
                  <Skeleton
                    className="size-4 shrink-0"
                    data-testid="loading-skeleton"
                  />
                  <Skeleton
                    className="h-5 w-2/3 max-w-full"
                    data-testid="loading-skeleton"
                  />
                </div>
                <div className="col-start-2 row-span-2 row-start-1 self-start justify-self-end">
                  <Skeleton
                    className="h-7 w-20 max-w-full"
                    data-testid="loading-skeleton"
                  />
                </div>
              </CardHeader>
              <CardContent>
                <ul className="grid gap-3">
                  {Array.from({ length: 2 }, (_, row) => (
                    <li className="flex items-start gap-3" key={row}>
                      <Skeleton
                        className="mt-1 size-4 shrink-0"
                        data-testid="loading-skeleton"
                      />
                      <div className="min-w-0 flex-1 sm:flex sm:items-baseline sm:justify-between sm:gap-4">
                        <Skeleton
                          className="h-4 w-2/3 max-w-full"
                          data-testid="loading-skeleton"
                        />
                        <Skeleton
                          className="mt-1 h-4 w-24 max-w-full sm:mt-0"
                          data-testid="loading-skeleton"
                        />
                      </div>
                      <Skeleton
                        className="size-7 shrink-0"
                        data-testid="loading-skeleton"
                      />
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}
