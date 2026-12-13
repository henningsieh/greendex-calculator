"use client";
import { useTranslations } from "@greendex/i18n/client";
import { spanInDays } from "@greendex/i18n/datetime";
import { ArrowLeftIcon, ArrowRightIcon, PanelRightOpenIcon } from "lucide-react";

import type { Project } from "@/features/participations/components/spa/workspace-data";
import { Link } from "@/lib/i18n/routing";
import { CountryValue } from "@/ui-sdk/country-value";
import { DateValue, Count } from "@/ui-sdk/data-value";
import { ListButton } from "@/ui-sdk/list-controls";

import { ProjectActions, openProjectTab } from "./project-actions";
import { ProjectStatusPill } from "./project-status-pill";

export function ProjectHeader({ project }: { project: Project }) {
  const t = useTranslations("projects");
  const hosted = project.relationship === "hosted";
  return (
    <header className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pe-7">
        <Link
          href="/app/projects"
          className="inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-muted-foreground no-underline hover:text-primary"
        >
          <ArrowLeftIcon aria-hidden className="size-4" />
          {t("page.title")}
        </Link>
        <ProjectStatusPill status={project.status} />
      </div>
      <div className="relative flex items-center justify-between gap-3">
        <h1
          title={project.name}
          className="min-w-0 truncate text-2xl font-semibold tracking-tight @lg/work:text-3xl"
        >
          {project.name}
        </h1>
        <ProjectActions key={project.id} project={project} />
      </div>
      <div className="flex items-center justify-between gap-4 text-sm">
        <CountryValue code={project.country} place={project.location} />
        <span
          data-testid="project-role"
          className="ms-auto shrink-0 rounded-md border border-border px-2 py-0.5 text-xs text-muted-foreground"
        >
          {t(hosted ? "list.hostRole" : "list.partnerRole")}
        </span>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4 border-y border-border py-5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="grid gap-1">
            <span className="text-xs text-muted-foreground">
              {t("create.startDate")}
            </span>
            <DateValue value={project.startDate} />
          </div>
          <ArrowRightIcon aria-hidden className="size-4 text-muted-foreground" />
          <div className="grid gap-1">
            <span className="text-xs text-muted-foreground">
              {t("create.endDate")}
            </span>
            <DateValue value={project.endDate} />
          </div>
          <div className="grid gap-1 text-xs">
            <span className="text-muted-foreground">
              {t("create.spanDays", {
                count: spanInDays(project.startDate, project.endDate),
              })}
            </span>
            <span className="font-medium">
              {project.daysLeft < 0
                ? t("workspace.ended")
                : t("workspace.daysLeft", { count: project.daysLeft })}
            </span>
          </div>
        </div>
        <ListButton
          data-testid="project-open-people"
          onClick={(e) => openProjectTab(e.currentTarget, "people")}
          className="gap-2 bg-primary px-3 text-primary-foreground hover:bg-primary/90"
        >
          <PanelRightOpenIcon aria-hidden />
          {t(hosted ? "panel.participants" : "panel.participations")}
          <Count value={project.participantCount} />
        </ListButton>
      </div>
      {project.archived && (
        <p className="text-sm text-muted-foreground">
          {t("workspace.archiveReadOnly")}
        </p>
      )}
    </header>
  );
}
