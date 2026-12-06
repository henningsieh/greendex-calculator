"use client";

import { useTranslations } from "@greendex/i18n/client";
import { useDateFormat } from "@greendex/i18n/datetime/client";
import type { ReactNode } from "react";

import { CountryValue } from "@/components/country-value";
import { FieldLineSkeleton } from "@/features/participations/components/field-line-skeleton";
import { ParticipationProjectHeader } from "@/features/participations/components/participation-project-header";
import { ProjectArchiveBadge } from "@/features/projects/components/project-status-badge";
import type { Outputs } from "@/lib/orpc/router";

export type PartnerParticipationProject = Pick<
  Extract<Outputs["projects"]["get"], { relationship: "partner" }>,
  | "name"
  | "hostingOrganization"
  | "country"
  | "location"
  | "startDate"
  | "endDate"
  | "archived"
  | "participantCount"
>;

export function PartnerParticipationProjectHeader({
  project,
  roster,
  archiveExplanation,
}: {
  project?: PartnerParticipationProject;
  roster?: Pick<
    Outputs["participations"]["listPartnership"],
    "projectName" | "organizationNames" | "projectArchived"
  >;
  archiveExplanation?: ReactNode;
}) {
  const t = useTranslations("participations");
  const dateFormat = useDateFormat();
  const name = roster?.projectName ?? project?.name;
  const host =
    roster?.organizationNames.host ?? project?.hostingOrganization.name;
  const archived = roster?.projectArchived ?? project?.archived;

  return (
    <div className="flex flex-col gap-4">
      <ParticipationProjectHeader
        name={name ?? null}
        organizations={[
          {
            label: t("page.hosting"),
            names: host == null ? null : [host],
            kind: "host",
          },
        ]}
        location={
          project ? (
            <CountryValue code={project.country} place={project.location} />
          ) : !roster ? (
            <FieldLineSkeleton className="w-36" />
          ) : undefined
        }
        period={
          project ? (
            dateFormat.range(project.startDate, project.endDate, "date.long")
          ) : !roster ? (
            <FieldLineSkeleton className="w-36" />
          ) : undefined
        }
        status={
          archived == null ? null : (
            <ProjectArchiveBadge status={archived ? "archived" : "active"} />
          )
        }
        metrics={[]}
      />
      {archived && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>{t("app.archiveReadOnly")}</span>
          {archiveExplanation}
        </div>
      )}
    </div>
  );
}
