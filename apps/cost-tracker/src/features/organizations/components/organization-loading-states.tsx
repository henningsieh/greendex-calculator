"use client";

import { useTranslations } from "@greendex/i18n/client";

import { BadgeSkeleton } from "@/components/badge-skeleton";
import { InvisibleLabelSkeleton } from "@/components/invisible-label-skeleton";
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
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

/**
 * Full-page fallback for the Organization routes. Uses the shared route
 * header skeleton (breadcrumb + page header) so the header does not jump
 * when the real breadcrumb streams in.
 */
export function OrganizationPageSkeleton() {
  return (
    <ProtectedPageFrame
      header={
        <ProtectedRouteHeaderLoading breadcrumbSegments={0} actionCount={0} />
      }
    >
      <OrganizationSettingsSkeleton />
    </ProtectedPageFrame>
  );
}

/**
 * Kept for the existing body seam: settings is the default Organization
 * view, so the shared section fallback mirrors the settings form.
 */
export function OrganizationSectionSkeleton() {
  return <OrganizationSettingsSkeleton />;
}

export function OrganizationSettingsSkeleton() {
  const t = useTranslations("organizations");
  return (
    <LoadingRegion label={t("loading.label")}>
      <Card className="w-full max-w-2xl" aria-hidden="true">
        <CardContent>
          <FieldGroup className="gap-4">
            <Field>
              <FieldLabel>
                <InvisibleLabelSkeleton>
                  {t("settings.name")}
                </InvisibleLabelSkeleton>
              </FieldLabel>
              <Skeleton className="h-10 w-full" data-testid="loading-skeleton" />
            </Field>
            <Field className="max-w-xs">
              <FieldLabel>
                <InvisibleLabelSkeleton>
                  {t("settings.country")}
                </InvisibleLabelSkeleton>
              </FieldLabel>
              <Skeleton
                className="h-10 w-full"
                data-testid="organization-country-loading"
              />
            </Field>
            <Skeleton
              className="h-10 w-36 max-w-full"
              data-testid="loading-skeleton"
            />
          </FieldGroup>
        </CardContent>
      </Card>
    </LoadingRegion>
  );
}

/**
 * Mirrors `OrganizationTeam` exactly like `ProjectScopeTabsLoading` does
 * for the project list: the same `SectionTabs` family, so the tab row,
 * the `border-b` line and the trigger `py-4` boxes are identical. Tab
 * widths are driven by translated copy, which is static, so each trigger
 * keeps its real label rendered invisible with a skeleton bar painted over
 * it (`absolute inset-0`). The invitations trigger also keeps an invisible
 * single-digit badge (`0`) so the gap + pill width matches the resolved
 * tab; a double-digit count differs by one digit width only.
 *
 * Below, the members `Card` keeps its real `CardHeader` (title +
 * description, invisible + overlay) and `Table` frame. Header cells keep
 * `h-12` with invisible column labels; body cells keep `p-3` with `h-5`
 * bars (`text-sm` 20px line) and one `h-6` badge bar.
 */
export function OrganizationTeamSkeleton() {
  const t = useTranslations("organizations");
  return (
    <LoadingRegion label={t("loading.staff")}>
      <SectionTabs defaultValue="members">
        <SectionTabsSkeleton
          tabs={[
            { value: "members", label: t("team.membersTitle") },
            {
              value: "invitations",
              label: t("team.pendingTitle"),
              badge: <Badge variant="secondary">0</Badge>,
            },
          ]}
        />
        <SectionTabsContent value="members">
          <Card>
            <CardHeader>
              <CardTitle>
                <InvisibleLabelSkeleton>
                  {t("team.membersTitle")}
                </InvisibleLabelSkeleton>
              </CardTitle>
              <CardDescription>
                <InvisibleLabelSkeleton>
                  {t("team.membersDescription")}
                </InvisibleLabelSkeleton>
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>
                      <InvisibleLabelSkeleton>
                        {t("team.columns.name")}
                      </InvisibleLabelSkeleton>
                    </TableHead>
                    <TableHead>
                      <InvisibleLabelSkeleton>
                        {t("team.columns.email")}
                      </InvisibleLabelSkeleton>
                    </TableHead>
                    <TableHead>
                      <InvisibleLabelSkeleton>
                        {t("team.columns.roles")}
                      </InvisibleLabelSkeleton>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {Array.from({ length: 3 }, (_, index) => (
                    <TableRow key={index}>
                      <TableCell>
                        <Skeleton
                          className="h-5 w-full max-w-40"
                          data-testid="loading-skeleton"
                        />
                      </TableCell>
                      <TableCell>
                        <Skeleton
                          className="h-5 w-full max-w-40"
                          data-testid="loading-skeleton"
                        />
                      </TableCell>
                      <TableCell>
                        <BadgeSkeleton
                          variant="secondary"
                          label={t("roles.owner")}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </SectionTabsContent>
      </SectionTabs>
    </LoadingRegion>
  );
}
