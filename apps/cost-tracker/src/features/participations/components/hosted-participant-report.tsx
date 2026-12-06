"use client";

import { useTranslations } from "@greendex/i18n/client";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Suspense } from "react";

import { CountryValue } from "@/components/country-value";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { useParticipationLabel } from "@/features/breadcrumbs/use-participation-label";
import { HostedParticipantGroup } from "@/features/participations/components/hosted-participant-group";
import {
  HostedProjectHeader,
  type HostedProjectContext,
} from "@/features/participations/components/hosted-project-header";
import {
  ParticipantCard,
  ParticipantGrid,
} from "@/features/participations/components/participant-card";
import { ParticipationHeader } from "@/features/participations/components/participation-header";
import { AssignedPartnersEmpty } from "@/features/projects/components/assigned-partners-empty";
import { ProjectIdSchema } from "@/features/projects/validation-schemas";
import { useDeferredPermission } from "@/hooks/use-deferred-permission";
import { orpcQuery } from "@/lib/orpc/orpc";
import type { Outputs } from "@/lib/orpc/router";

type PartnerOrganizationGroup =
  Outputs["participations"]["listHostedReport"]["organizations"][number];

export function HostedParticipantReport({
  projectId,
  project,
  canManagePartnerships = false,
}: {
  projectId: string;
  project?: HostedProjectContext;
  canManagePartnerships?: boolean | Promise<boolean>;
}) {
  const t = useTranslations("participations");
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
  return (
    <section
      data-testid="hosted-participant-report"
      aria-label={label}
      className="space-y-6"
      data-agreement-published={data.agreement.published}
    >
      {displayedProject ? (
        <HostedProjectHeader
          project={displayedProject}
          counts={{
            participants: total,
            organizations: data.organizations.length,
          }}
        />
      ) : (
        <ParticipationHeader
          metrics={[
            { label: t("report.participants"), value: total },
            { label: t("report.partners"), value: data.organizations.length },
          ]}
        />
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
        <Suspense
          fallback={
            <AssignedPartnersEmpty
              projectId={projectId}
              canManage={false}
              testId="report-empty"
            />
          }
        >
          <HostedReportEmpty
            projectId={projectId}
            canManage={
              displayedProject && !displayedProject.archived
                ? canManagePartnerships
                : false
            }
          />
        </Suspense>
      ) : (
        data.organizations.map((group) => (
          <PartnerOrganizationParticipants group={group} key={group.id} />
        ))
      )}
    </section>
  );
}

function HostedReportEmpty({
  projectId,
  canManage,
}: {
  projectId: string;
  canManage: boolean | Promise<boolean>;
}) {
  const allowed = useDeferredPermission(canManage);
  return (
    <AssignedPartnersEmpty
      projectId={projectId}
      canManage={allowed}
      testId="report-empty"
    />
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
    <HostedParticipantGroup
      group={group}
      headingId={headingId}
      testId={`report-organization-${group.id}`}
    >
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
                        truncate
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
    </HostedParticipantGroup>
  );
}
