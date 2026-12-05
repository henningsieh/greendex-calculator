import { getTranslations } from "@greendex/i18n/server";
import { headers } from "next/headers";
import { Suspense } from "react";

import { PageActionBarSkeleton } from "@/components/page-action-bar";
import {
  DeferredPageActions,
  ProtectedPageLayout,
} from "@/components/protected-page-layout";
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
  const t = await getTranslations("projects");
  return (
    <ProtectedPageLayout
      header={{
        page: "projects",
        title: t("page.title"),
        description: t("page.description"),
        actionBar: (
          <DeferredPageActions
            measure={
              <PageActionBarSkeleton
                actions={[
                  { id: "new-project", label: t("create.submit"), primary: true },
                ]}
                measureOnly
              />
            }
          >
            <CreateProjectAction />
          </DeferredPageActions>
        ),
      }}
    >
      <Suspense fallback={<ProjectListLoading />}>
        <ProjectListSection searchParams={searchParams} />
      </Suspense>
    </ProtectedPageLayout>
  );
}

async function CreateProjectAction() {
  const canCreate = await hasCostTrackerPermissions(await headers(), {
    project: ["create"],
  }).catch((error: unknown) => {
    if (isPresentationRefusal(error)) return false;
    throw error;
  });
  return canCreate ? <CreateProjectDialog /> : null;
}
