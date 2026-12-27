"use client";

import { useTranslations } from "@greendex/i18n/client";

import { spaProjectPath } from "@/app/paths";
import { LoadError } from "@/features/participations/components/spa/panel-controls";
import { ProjectStatusPill } from "@/features/projects/components/spa/project-status-pill";
import { WorkspaceBackLink } from "@/features/shell/components/spa/workspace-back-link";
import { Link } from "@/lib/i18n/routing";
import { CountryValue } from "@/ui-sdk/country-value";
import { Count, DateValue } from "@/ui-sdk/data-value";

import { usePartners } from "./partners-data";
import { partnersMainClass, PartnersRowsSkeleton } from "./partners-skeleton";

export function PartnerProfile({ partnerId }: { partnerId: string }) {
  const t = useTranslations("partnerships");
  const query = usePartners();
  const partner = query.data?.find(({ id }) => id === partnerId);

  return (
    <div className={partnersMainClass}>
      <WorkspaceBackLink href="/app/partners" data-testid="partners-back">
        {t("partnerOrganizations.page.title")}
      </WorkspaceBackLink>
      {query.isError ? (
        <LoadError query={query} />
      ) : !query.data ? (
        <PartnersRowsSkeleton />
      ) : !partner ? (
        <h1 data-testid="partner-unavailable" className="text-xl font-semibold">
          {t("workspace.unavailable")}
        </h1>
      ) : (
        <article
          className="space-y-6"
          data-testid="partner-profile"
          data-organization-id={partner.id}
          data-project-count={partner.projects.length}
          data-earliest-assignment={partner.earliestAssignment.toISOString()}
        >
          <header className="space-y-4">
            <h1 className="text-2xl font-semibold tracking-tight wrap-anywhere sm:text-3xl">
              {partner.name}
            </h1>
            <dl className="flex flex-wrap gap-x-8 gap-y-3 border-y border-border py-4 text-sm">
              <div className="grid gap-1">
                <dt className="text-xs text-muted-foreground">
                  {t("workspace.country")}
                </dt>
                <dd>
                  <CountryValue code={partner.country} />
                </dd>
              </div>
              <div className="grid gap-1">
                <dt className="text-xs text-muted-foreground">
                  {t("workspace.projects")}
                </dt>
                <dd>
                  <Count value={partner.projects.length} />
                </dd>
              </div>
              <div className="grid gap-1">
                <dt className="text-xs text-muted-foreground">
                  {t("workspace.earliestAssignment")}
                </dt>
                <dd>
                  <DateValue value={partner.earliestAssignment} />
                </dd>
              </div>
            </dl>
          </header>
          <section className="space-y-2">
            <h2 className="text-lg font-semibold">
              {t("workspace.sharedProjects")}
            </h2>
            <ul className="divide-y divide-border">
              {partner.projects.map((project) => (
                <li key={project.projectId}>
                  <Link
                    href={spaProjectPath(project.projectId)}
                    data-testid={`partner-project-${project.projectId}`}
                    data-assigned-at={project.assignedAt.toISOString()}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-3 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="min-w-0 text-sm font-medium wrap-anywhere">
                      {project.projectName}
                    </span>
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <ProjectStatusPill status={project.projectStatus} compact />
                      <span className="text-xs text-muted-foreground">
                        {t("workspace.assigned")}{" "}
                        <DateValue value={project.assignedAt} />
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </article>
      )}
    </div>
  );
}
