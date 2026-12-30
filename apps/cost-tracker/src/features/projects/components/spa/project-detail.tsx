"use client";
import { useTranslations } from "@greendex/i18n/client";
import { use } from "react";

import { spaClaimReviewPath } from "@/app/paths";
import {
  isClaimAwaitingReview,
  isClaimReviewable,
} from "@/features/claims/claim-lifecycle";
import { ClaimStatusRow } from "@/features/claims/components/spa/claim-status-row";
import { LoadError } from "@/features/participations/components/spa/panel-controls";
import {
  AgreementProgress,
  GroupProgress,
  RosterSummary,
} from "@/features/participations/components/spa/participation-summary";
import {
  useProject,
  useReport,
  useRoster,
  type Hosted,
  type Partner,
} from "@/features/participations/components/spa/workspace-data";
import { openDestinationPanel } from "@/features/shell/components/panel-controls";
import { Link } from "@/lib/i18n/routing";
import { CountryValue } from "@/ui-sdk/country-value";
import { Count, DateValue } from "@/ui-sdk/data-value";

import { ProjectDetailSkeleton } from "./project-detail-skeleton";
import { ProjectHeader } from "./project-header";

export function ProjectDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const t = useTranslations("projects");
  const query = useProject(id);
  if (!query || query.isPending) return <ProjectDetailSkeleton />;
  if (query.isError)
    return (
      <div className="p-6">
        <Link href="/app/projects">{t("page.title")}</Link>
        <LoadError query={query} />
      </div>
    );
  const project = query.data;
  return (
    <article
      data-testid="project-detail"
      data-project-id={id}
      className="@container/work mx-auto w-full max-w-5xl"
    >
      <div className="space-y-7 p-4 @lg/work:px-8 @lg/work:py-6 @3xl/work:px-12">
        <ProjectHeader project={project} />
        {project.relationship === "hosted" ? (
          <HostOverview project={project} />
        ) : (
          <PartnerOverview project={project} />
        )}
      </div>
    </article>
  );
}
function HostOverview({ project }: { project: Hosted }) {
  const t = useTranslations("projects");
  const report = useReport(project.id);
  const groups = report.data?.organizations;
  const byOrg = new Map(groups?.map((g) => [g.id, g]));
  const partners = project.partnerOrganizations;
  const reviews = partners.filter(({ claimStatus }) =>
    isClaimAwaitingReview(claimStatus),
  ).length;
  return (
    <>
      <AgreementProgress report={report} />

      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">
            {t("workspace.partnerships")} <Count value={partners.length} />
          </h2>
          <span
            data-testid="project-claims-in-review"
            data-count={reviews}
            className="text-xs text-muted-foreground"
          >
            {t("workspace.claimsInReview")} <Count value={reviews} />
          </span>
        </div>
        {!partners.length ? (
          <p className="text-sm text-muted-foreground">
            {t("workspace.noPartners")}
          </p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-card px-4">
            {partners.map((item) => {
              const group = byOrg.get(item.organizationId);
              return (
                <li
                  key={item.id}
                  className="grid items-center gap-3 py-4 text-sm @lg/work:grid-cols-[1fr_auto]"
                >
                  <div className="grid min-w-0 gap-1.5">
                    <h3 className="font-semibold wrap-anywhere">
                      {item.organizationName}
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      {group && <CountryValue code={group.country} />}
                      <span>
                        {t("workspace.assigned")}{" "}
                        <DateValue value={item.assignedAt} />
                      </span>
                    </div>
                  </div>
                  <div className="grid gap-1.5 text-xs @lg/work:justify-items-end">
                    <ClaimStatusRow status={item.claimStatus} />
                    {isClaimReviewable(item.claimStatus) && (
                      <Link
                        aria-label={`${t("workspace.claimsInReview")}: ${item.organizationName}`}
                        className="font-medium text-primary hover:text-primary/80 focus-visible:ring-2 focus-visible:ring-ring"
                        data-testid={`project-claim-review-${item.id}`}
                        href={spaClaimReviewPath(item.id)}
                        onClick={(event) =>
                          openDestinationPanel(
                            "claim-reviews",
                            event.currentTarget,
                          )
                        }
                      >
                        {t("workspace.claimsInReview")}
                      </Link>
                    )}
                    {group && <GroupProgress group={group} />}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}

function PartnerOverview({ project }: { project: Partner }) {
  const t = useTranslations("projects");
  const item = project.partnership;
  const roster = useRoster(item.id);
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-semibold">{t("workspace.partnership")}</h2>
      <dl className="divide-y divide-border rounded-xl border border-border bg-card px-4 text-sm [&_dd]:font-medium [&_dd]:wrap-anywhere [&_dt]:text-muted-foreground [&>div]:flex [&>div]:flex-wrap [&>div]:items-center [&>div]:justify-between [&>div]:gap-2 [&>div]:py-3">
        <div>
          <dt>{t("workspace.hostingOrganization")}</dt>
          <dd>{project.hostingOrganization.name}</dd>
        </div>
        <div>
          <dt>{t("panel.claim")}</dt>
          <dd>
            <ClaimStatusRow status={item.claimStatus} />
          </dd>
        </div>
        <div>
          <dt>{t("workspace.assigned")}</dt>
          <dd>
            <DateValue value={item.assignedAt} />
          </dd>
        </div>
        <div>
          <dt>{t("workspace.assignmentUpdated")}</dt>
          <dd>
            <DateValue value={item.updatedAt} />
          </dd>
        </div>
        {roster.data && <RosterSummary data={roster.data} />}
      </dl>
      {roster.isError && <LoadError query={roster} />}
    </section>
  );
}
