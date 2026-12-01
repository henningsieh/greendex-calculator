import { getTranslations } from "@greendex/i18n/server";
import { headers } from "next/headers";
import { Suspense } from "react";

import { ProtectedPageLayout } from "@/components/protected-page-layout";
import { RouteTransition } from "@/components/view-transition-boundaries";
import { ProtectedRouteHeader } from "@/features/breadcrumbs/components/protected-route-header";
import { CreateProjectDialog } from "@/features/projects/components/create-project-dialog";
import { ProjectListLoading } from "@/features/projects/components/project-list-loading";
import { ProjectListSection } from "@/features/projects/components/project-list-section";
import { hasCostTrackerPermissions } from "@/lib/orpc/middleware";
import { isPresentationRefusal } from "@/lib/orpc/presentation-refusal";
import { hasOrganizationMembership } from "@/lib/session";

interface ProjectsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function ProjectsPage(
  { searchParams }: ProjectsPageProps = {
    searchParams: Promise.resolve({}),
  },
) {
  // Recovery has no Organization context yet; do not prefetch scoped data.
  if (!(await hasOrganizationMembership())) return null;
  const t = await getTranslations("projects.page");
  // A refusal is the shell's recovery screens talking, not a broken page.
  const canCreate = await hasCostTrackerPermissions(await headers(), {
    project: ["create"],
  }).catch((error: unknown) => {
    if (isPresentationRefusal(error)) return false;
    throw error;
  });

  return (
    <RouteTransition>
      <div className="min-w-0">
        <ProtectedPageLayout
          header={
            <ProtectedRouteHeader
              page="projects"
              title={t("title")}
              description={t("description")}
              rightButton={canCreate ? <CreateProjectDialog /> : undefined}
            />
          }
        >
          <Suspense fallback={<ProjectListLoading />}>
            <ProjectListSection searchParams={searchParams} />
          </Suspense>
        </ProtectedPageLayout>
      </div>
    </RouteTransition>
  );
}
