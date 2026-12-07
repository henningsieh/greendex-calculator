import { getDateFormat } from "@greendex/i18n/datetime/server";
import { getTranslations } from "@greendex/i18n/server";
import { notFound } from "next/navigation";

import { CountryValue } from "@/components/country-value";
import { ProjectStatusBadge } from "@/features/projects/components/project-status-badge";
import { orpc } from "@/lib/orpc/orpc";

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const t = await getTranslations("projects.workspace");
  const format = await getDateFormat();

  const project = await orpc.projects.get({ projectId: id }).catch(function () {
    return null;
  });
  if (!project) notFound();

  return (
    <article
      data-testid="project-detail"
      className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-8"
    >
      <header className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {project.name}
          </h1>
          <ProjectStatusBadge status={project.archived ? "archived" : "open"} />
        </div>
        <p className="text-sm text-muted-foreground">
          <CountryValue code={project.country} place={project.location} />
        </p>
      </header>

      <dl className="grid gap-4 rounded-2xl border border-border bg-card p-5 sm:grid-cols-3">
        <div className="flex flex-col gap-1">
          <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {t("participants")}
          </dt>
          <dd className="text-lg font-semibold tabular-nums">
            {project.participantCount}
          </dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {t("period")}
          </dt>
          <dd className="text-sm text-foreground">
            {format.range(project.startDate, project.endDate, "date.medium")}
          </dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {t("remaining")}
          </dt>
          <dd className="text-lg font-semibold tabular-nums">
            {project.daysLeft < 0
              ? t("ended")
              : t("daysLeft", { count: project.daysLeft })}
          </dd>
        </div>
      </dl>
    </article>
  );
}
