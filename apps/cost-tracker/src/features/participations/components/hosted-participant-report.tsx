"use client";

import { useTranslations } from "@greendex/i18n/client";
import { useDateFormat } from "@greendex/i18n/datetime/client";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";

import { CountryValue } from "@/components/country-value";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  ParticipantCard,
  ParticipantGrid,
} from "@/features/participations/components/participant-card";
import { ParticipationHeader } from "@/features/participations/components/participation-header";
import { ParticipationProjectHeader } from "@/features/participations/components/participation-project-header";
import { useParticipationLabel } from "@/features/participations/use-participation-label";
import { AssignedPartnersEmpty } from "@/features/projects/components/assigned-partners-empty";
import { ProjectArchiveBadge } from "@/features/projects/components/project-status-badge";
import { ProjectIdSchema } from "@/features/projects/validation-schemas";
import { orpcQuery } from "@/lib/orpc/orpc";
import type { Outputs } from "@/lib/orpc/router";

type PartnerOrganizationGroup =
  Outputs["participations"]["listHostedReport"]["organizations"][number];

type HostedProject = Pick<
  Extract<Outputs["projects"]["get"], { relationship: "hosted" }>,
  "name" | "location" | "country" | "startDate" | "endDate" | "archived"
> & { partnerOrganizations: readonly { organizationName: string }[] };

export function HostedParticipantReport({
  projectId,
  project,
  canManagePartnerships = false,
}: {
  projectId: string;
  project?: HostedProject;
  canManagePartnerships?: boolean;
}) {
  const t = useTranslations("participations");
  const dateFormat = useDateFormat();
  const label = useParticipationLabel("participants");
  const { data } = useSuspenseQuery(
    orpcQuery.participations.listHostedReport.queryOptions({
      input: { projectId },
      meta: { costTrackerORPC: true },
    }),
  );
  const { data: currentProject } = useQuery({
    ...orpcQuery.projects.get.queryOptions({
      input: { projectId },
      meta: { costTrackerORPC: true },
    }),
    enabled: ProjectIdSchema.safeParse(projectId).success,
  });
  const displayedProject =
    currentProject?.relationship === "hosted" ? currentProject : project;
  const total = data.organizations.reduce(
    (sum, group) => sum + group.participantCount,
    0,
  );
  const metrics = [
    { label: t("report.participants"), value: total },
    { label: t("report.partners"), value: data.organizations.length },
  ];

  return (
    <section
      data-testid="hosted-participant-report"
      aria-label={label}
      className="space-y-6"
      data-agreement-published={data.agreement.published}
    >
      {displayedProject ? (
        <>
          <ParticipationProjectHeader
            name={displayedProject.name}
            organizations={[
              {
                label: t("page.partner"),
                names: displayedProject.partnerOrganizations.map(
                  (partner) => partner.organizationName,
                ),
                kind: "partner",
                empty: t("report.notSet"),
              },
            ]}
            location={
              <CountryValue
                code={displayedProject.country}
                place={displayedProject.location}
              />
            }
            period={dateFormat.range(
              displayedProject.startDate,
              displayedProject.endDate,
              "date.long",
            )}
            status={
              <ProjectArchiveBadge
                status={displayedProject.archived ? "archived" : "active"}
              />
            }
            metrics={metrics}
          />
          {displayedProject.archived && (
            <p className="text-sm text-muted-foreground">
              {t("app.archiveReadOnly")}
            </p>
          )}
        </>
      ) : (
        <ParticipationHeader metrics={metrics} />
      )}
      {!data.agreement.published && (
        <p
          className="text-sm text-muted-foreground"
          data-testid="unpublished-agreement"
        >
          {t("report.agreementVersion")} {data.agreement.versionId}{" "}
          {t("report.agreementUnpublished")}
        </p>
      )}
      {data.organizations.length === 0 ? (
        <AssignedPartnersEmpty
          projectId={projectId}
          canManage={
            canManagePartnerships &&
            !!displayedProject &&
            !displayedProject.archived
          }
          testId="report-empty"
        />
      ) : (
        data.organizations.map((group) => (
          <PartnerOrganizationParticipants group={group} key={group.id} />
        ))
      )}
    </section>
  );
}

function PartnerOrganizationParticipants({
  group,
}: {
  group: PartnerOrganizationGroup;
}) {
  const t = useTranslations("participations");
  const headingId = `organization-${group.id}`;
  return (
    <section
      data-testid={`report-organization-${group.id}`}
      aria-labelledby={headingId}
      className="space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id={headingId} className="text-lg font-semibold wrap-anywhere">
            {group.name}
          </h2>
          <div className="text-sm text-muted-foreground">
            <CountryValue code={group.country} fallback={t("report.notSet")} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge data-participant-count={group.participantCount}>
            {t("report.participantCount", { count: group.participantCount })}
          </Badge>
          <Badge variant="secondary" data-completed-count={group.completedCount}>
            {group.completedCount} {t("report.completed")}
          </Badge>
          <Badge variant="secondary" data-pending-count={group.pendingCount}>
            {group.pendingCount} {t("report.pending")}
          </Badge>
        </div>
      </div>
      <ParticipantGrid label={group.name}>
        {group.participants.length === 0 ? (
          <li data-testid="report-group-empty">
            <Card size="sm">
              <CardContent>{t("report.emptyGroup")}</CardContent>
            </Card>
          </li>
        ) : (
          group.participants.map((participant) => (
            <li
              key={participant.id}
              data-testid={`report-participant-${participant.id}`}
            >
              <ParticipantCard
                name={participant.displayName}
                status={
                  <Badge
                    data-agreement-status={participant.agreement}
                    variant={
                      participant.agreement === "completed"
                        ? "default"
                        : "secondary"
                    }
                  >
                    {participant.agreement === "completed"
                      ? t("report.agreementCompleted")
                      : t("report.agreementPending")}
                  </Badge>
                }
                fields={[
                  {
                    label: t("report.email"),
                    value: participant.email ?? t("report.noEmail"),
                  },
                  {
                    label: t("report.countryHeader"),
                    value: (
                      <CountryValue
                        code={participant.country}
                        fallback={t("report.notSet")}
                      />
                    ),
                  },
                ]}
              />
            </li>
          ))
        )}
      </ParticipantGrid>
    </section>
  );
}
