"use client";

import { useFormatter, useTranslations } from "@greendex/i18n/client";

import type { ProjectListData } from "@/features/projects/types";

export function ProjectListMetrics({ data }: { data: ProjectListData }) {
  const t = useTranslations("projects.list");
  const format = useFormatter();
  const projectCount = data.metrics.filtered.projectCount;
  const projectTotal = data.metrics.whole.projectCount;
  const items = [
    {
      id: "projects",
      label:
        projectCount !== projectTotal
          ? t("metrics.projectsTotal", { count: format.number(projectTotal) })
          : t("metrics.projects"),
      value: projectCount,
    },
  ];
  if (data.scope === "hosted") {
    const partnerCount = data.metrics.filtered.partnerOrganizationCount;
    const partnerTotal = data.metrics.whole.partnerOrganizationCount;
    items.push({
      id: "partners",
      label:
        partnerCount !== partnerTotal
          ? t("metrics.partnersTotal", { count: format.number(partnerTotal) })
          : t("metrics.partners"),
      value: partnerCount,
    });
  }

  return (
    <dl
      className="flex flex-wrap gap-x-6 gap-y-1"
      data-testid="project-list-metrics"
    >
      {items.map(({ id, label, value }) => (
        <div className="flex items-baseline gap-2 text-base" key={id}>
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="font-semibold tabular-nums">{format.number(value)}</dd>
        </div>
      ))}
    </dl>
  );
}
