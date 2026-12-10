import { getTranslations } from "@greendex/i18n/server";
import { notFound } from "next/navigation";

import { ClaimStatusRow } from "@/features/claims/components/spa/claim-status-row";
import { ProjectPanelRow } from "@/features/projects/components/spa/project-panel-row";
import { readProject } from "@/features/projects/project-read.server";
import { orpc } from "@/lib/orpc/orpc";

/**
 * The relations of the selected Project, rendered into the side panel. The
 * route owns this content; the page wraps it in its own Suspense boundary so a
 * client navigation shows the skeleton immediately.
 */
export async function ProjectPanel({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const t = await getTranslations("projects.panel");

  const project = await readProject(id);
  if (!project) notFound();

  if (project.relationship === "partner") {
    return (
      <div className="flex flex-col gap-1.5" data-testid="project-panel">
        <ProjectPanelRow
          entity="claim"
          label={t("claim")}
          value={
            project.partnership.claimStatus ? (
              <ClaimStatusRow status={project.partnership.claimStatus} />
            ) : (
              <span className="text-muted-foreground">{t("noClaim")}</span>
            )
          }
        />
        <ProjectPanelRow
          entity="participants"
          label={t("participations")}
          value={<span className="tabular-nums">{project.participantCount}</span>}
        />
        <ProjectPanelRow
          entity="organization"
          label={t("payoutAccounts")}
          value={<span className="text-muted-foreground">—</span>}
        />
      </div>
    );
  }

  // The Hosting side reads Participants, never Participation records: they come
  // grouped by the Organization that represents them, including Partners with
  // no Participants at all.
  const report = await orpc.participations
    .listHostedReport({ projectId: id })
    .catch(function () {
      return null;
    });

  return (
    <div className="flex flex-col gap-1.5" data-testid="project-panel">
      <ProjectPanelRow
        entity="claim"
        label={t("claims")}
        value={
          <span className="tabular-nums">
            {project.partnerOrganizations.length}
          </span>
        }
      />
      <ul className="flex flex-col gap-1 pl-8">
        {project.partnerOrganizations.map(function (partnership) {
          return (
            <li
              key={partnership.id}
              className="flex items-center justify-between gap-2 text-xs"
            >
              <span className="min-w-0 truncate text-muted-foreground">
                {partnership.organizationName}
              </span>
              {partnership.claimStatus ? (
                <ClaimStatusRow status={partnership.claimStatus} />
              ) : (
                <span className="text-muted-foreground">{t("noClaim")}</span>
              )}
            </li>
          );
        })}
      </ul>
      <ProjectPanelRow
        entity="participants"
        label={t("participants")}
        value={<span className="tabular-nums">{project.participantCount}</span>}
      />
      <ul className="flex flex-col gap-1 pl-8">
        {report?.organizations.map(function (group) {
          return (
            <li
              key={group.id}
              className="flex items-center justify-between gap-2 text-xs"
            >
              <span className="min-w-0 truncate text-muted-foreground">
                {group.name}
              </span>
              <span className="shrink-0 tabular-nums">
                {group.participantCount}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
