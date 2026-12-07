import { getTranslations } from "@greendex/i18n/server";
import { notFound } from "next/navigation";

import { ClaimStatusRow } from "@/features/projects/components/spa/claim-status-row";
import { ProjectPanelRow } from "@/features/projects/components/spa/project-panel-row";
import { orpc } from "@/lib/orpc/orpc";

/**
 * The relations of the selected Project, rendered on the server into the side
 * panel. The route owns this content; the shell only provides the surface.
 */
export default async function ProjectPanel({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const t = await getTranslations("projects.panel");

  const project = await orpc.projects.get({ projectId: id }).catch(function () {
    return null;
  });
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
        label={t("participations")}
        value={<span className="tabular-nums">{project.participantCount}</span>}
      />
    </div>
  );
}
