"use client";
import { useTranslations } from "@greendex/i18n/client";

import { Count } from "@/ui-sdk/data-value";

import { LoadError } from "./panel-controls";
import type { useReport, Roster } from "./workspace-data";

export function AgreementProgress({
  report,
}: {
  report: ReturnType<typeof useReport>;
}) {
  const t = useTranslations("participations");
  const groups = report.data?.organizations;
  const completed = groups?.reduce((sum, g) => sum + g.completedCount, 0) ?? 0;
  const total = groups?.reduce((sum, g) => sum + g.participantCount, 0) ?? 0;

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{t("joined.agreement")}</h2>
        {report.data && (
          <span className="ms-auto flex min-w-0 flex-wrap items-center justify-end gap-2 text-xs text-muted-foreground">
            {t("report.agreementVersion")}{" "}
            <span
              data-testid="agreement-version"
              className="rounded-md border border-border px-2 py-0.5 font-mono wrap-anywhere"
            >
              {report.data.agreement.versionId}
            </span>
          </span>
        )}
      </div>
      {report.isError ? (
        <LoadError query={report} />
      ) : !report.data ? (
        <div className="h-12 rounded-lg bg-muted motion-safe:animate-pulse" />
      ) : (
        <>
          {!report.data.agreement.published && (
            <p className="text-sm">
              {t("report.agreementVersion")} {report.data.agreement.versionId}{" "}
              {t("report.agreementUnpublished")}
            </p>
          )}
          <div className="flex flex-wrap justify-between gap-2 text-xs">
            <span>
              <Count value={completed} /> {t("report.completed")}
            </span>
            <span>
              <Count value={total - completed} /> {t("report.pending")}
            </span>
          </div>
          <div aria-hidden className="h-2 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-success"
              style={{ width: (total ? (100 * completed) / total : 0) + "%" }}
            />
          </div>
        </>
      )}
    </section>
  );
}

export function GroupProgress({
  group,
}: {
  group: { participantCount: number; completedCount: number };
}) {
  const t = useTranslations("participations");
  return (
    <span>
      {t("report.participantCount", { count: group.participantCount })} ·{" "}
      {group.completedCount} {t("report.completed")}
    </span>
  );
}

export function RosterSummary({ data }: { data: Roster }) {
  const t = useTranslations("participations");
  return (
    <>
      <div>
        <dt>{t("page.partner")}</dt>
        <dd>{data.organizationNames.partner}</dd>
      </div>

      <div>
        <dt>{t("invitations.title")}</dt>
        <dd>
          <Count value={data.invitations.length} />
        </dd>
      </div>
      <div>
        <dt>{t("links.title")}</dt>
        <dd>
          <Count value={data.registrationLinks.length} />
        </dd>
      </div>
      {data.organizers && (
        <div>
          <dt>{t("page.groupOrganizers")}</dt>
          <dd data-testid="organizer-summary" data-count={data.organizers.length}>
            <Count value={data.organizers.length} />
          </dd>
        </div>
      )}
    </>
  );
}
