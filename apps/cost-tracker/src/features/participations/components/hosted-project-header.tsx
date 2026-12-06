"use client";

import { useTranslations } from "@greendex/i18n/client";
import { useDateFormat } from "@greendex/i18n/datetime/client";

import { CountryValue } from "@/components/country-value";
import { FieldLineSkeleton } from "@/features/participations/components/field-line-skeleton";
import { ParticipationProjectHeader } from "@/features/participations/components/participation-project-header";
import { ProjectArchiveBadge } from "@/features/projects/components/project-status-badge";
import type { Outputs } from "@/lib/orpc/router";

export type HostedProjectContext = Pick<
  Extract<Outputs["projects"]["get"], { relationship: "hosted" }>,
  "name" | "location" | "country" | "startDate" | "endDate" | "archived"
> & { partnerOrganizations: readonly { organizationName: string }[] };

export function HostedProjectHeader({
  project,
  counts,
}: {
  project?: HostedProjectContext;
  counts?: { participants: number; organizations: number };
}) {
  const t = useTranslations("participations");
  const dateFormat = useDateFormat();
  return (
    <>
      <ParticipationProjectHeader
        name={project?.name ?? null}
        organizations={[
          {
            label: t("page.partner"),
            names:
              project?.partnerOrganizations.map(
                (partner) => partner.organizationName,
              ) ?? null,
            kind: "partner",
            empty: t("report.notSet"),
          },
        ]}
        location={
          project ? (
            <CountryValue code={project.country} place={project.location} />
          ) : (
            <FieldLineSkeleton className="w-36" />
          )
        }
        period={
          project ? (
            dateFormat.range(project.startDate, project.endDate, "date.long")
          ) : (
            <FieldLineSkeleton className="w-36" />
          )
        }
        status={
          project ? (
            <ProjectArchiveBadge
              status={project.archived ? "archived" : "active"}
            />
          ) : null
        }
        metrics={[
          {
            label: t("report.participants"),
            value: counts?.participants ?? null,
          },
          { label: t("report.partners"), value: counts?.organizations ?? null },
        ]}
      />
      {project?.archived && (
        <p className="text-sm text-muted-foreground">
          {t("app.archiveReadOnly")}
        </p>
      )}
    </>
  );
}
