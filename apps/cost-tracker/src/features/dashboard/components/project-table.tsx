"use client";

import { useTranslations } from "@greendex/i18n/client";

import { CountryValue } from "@/components/country-value";
import { ProjectStatusBadge } from "@/features/projects/components/project-status-badge";
import type { ProjectListRow } from "@/features/projects/types";

import styles from "./project-table.module.css";

export function ProjectTable({ rows }: { rows: ProjectListRow[] }) {
  const t = useTranslations("projects.dashboard");
  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
      <table className="w-full min-w-lg text-left text-sm">
        <caption className="px-5 pt-4 text-left text-sm font-semibold text-card-foreground">
          {t("tableCaption")}
        </caption>
        <thead>
          <tr className="border-b border-border text-xs tracking-wide text-muted-foreground uppercase">
            <th scope="col" className="px-5 py-3 font-semibold">
              {t("columnProject")}
            </th>
            <th scope="col" className="px-5 py-3 font-semibold">
              {t("columnStatus")}
            </th>
            <th scope="col" className="px-5 py-3 font-semibold">
              {t("columnLocation")}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(function (project) {
            return (
              <tr
                key={project.id}
                data-testid="spa-project-row"
                className="border-b border-border last:border-0"
              >
                <td className="px-5 py-3 font-medium text-card-foreground">
                  {project.name}
                </td>
                <td className="px-5 py-3">
                  <ProjectStatusBadge status={project.status} />
                </td>
                <td
                  className={styles.location + "px-5 py-3 text-muted-foreground"}
                >
                  <CountryValue code={project.country} place={project.location} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
