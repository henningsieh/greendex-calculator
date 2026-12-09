import { getDateFormat } from "@greendex/i18n/datetime/server";
import { getTranslations } from "@greendex/i18n/server";
import { notFound } from "next/navigation";

import { ProjectStatusPill } from "@/features/projects/components/spa/project-status-pill";
import { readProject } from "@/features/projects/project-read.server";
import { CountryValue } from "@/ui-sdk/country-value";

const ARTICLE_CLASS = "mx-auto flex w-full max-w-3xl flex-col gap-6 p-8";
const CARD_CLASS =
  "grid gap-4 rounded-2xl border border-border bg-card p-5 sm:grid-cols-3";

/**
 * The Project in the middle area. Asynchronous on purpose: the page above wraps
 * it in its own Suspense boundary, so a client navigation commits the shell and
 * this skeleton immediately and the record streams in behind it.
 */
export async function ProjectDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const t = await getTranslations("projects.workspace");
  const format = await getDateFormat();

  const project = await readProject(id);
  if (!project) notFound();

  return (
    <article data-testid="project-detail" className={ARTICLE_CLASS}>
      <header className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {project.name}
          </h1>
          <ProjectStatusPill status={project.archived ? "archived" : "open"} />
        </div>
        <p className="text-sm text-muted-foreground">
          <CountryValue code={project.country} place={project.location} />
        </p>
      </header>

      <dl className={CARD_CLASS}>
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

/**
 * Same box, same heights as ProjectDetail, so the record replaces it without a
 * shift. Colour and motion only; it carries no copy and no translation.
 */
export function ProjectDetailSkeleton() {
  return (
    <article
      aria-hidden="true"
      data-testid="project-detail-skeleton"
      className={ARTICLE_CLASS}
    >
      <header className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <span className="h-8 w-56 rounded-md bg-muted motion-safe:animate-pulse" />
          <span className="h-5 w-32 rounded-full bg-muted motion-safe:animate-pulse" />
        </div>
        <span className="h-4 w-40 rounded-sm bg-muted motion-safe:animate-pulse" />
      </header>

      <div className={CARD_CLASS}>
        {["w-24", "w-20", "w-16"].map(function (labelWidth) {
          return (
            <div key={labelWidth} className="flex flex-col gap-1">
              <span
                className={`h-3 ${labelWidth} rounded-sm bg-muted motion-safe:animate-pulse`}
              />
              <span className="h-6 w-16 rounded-sm bg-muted motion-safe:animate-pulse" />
            </div>
          );
        })}
      </div>
    </article>
  );
}
