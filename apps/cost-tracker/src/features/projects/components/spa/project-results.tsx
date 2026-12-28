"use client";
import { useTranslations } from "@greendex/i18n/client";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";

import { spaProjectPath, spaProjectPeoplePath } from "@/app/paths";
import { useParticipationLabel } from "@/features/breadcrumbs/use-participation-label";
import { NewProjectButton } from "@/features/projects/components/spa/project-creation";
import { ProjectStatusPill } from "@/features/projects/components/spa/project-status-pill";
import { ProjectResultsSkeleton } from "@/features/projects/components/spa/projects-index-skeleton";
import { SortIndicator } from "@/features/projects/components/spa/sort-indicator";
import type {
  ProjectListData,
  ProjectListRow,
  ProjectListScope,
  ProjectListState,
} from "@/features/projects/types";
import { Link } from "@/lib/i18n/routing";
import {
  projectVisibilityColumns,
  type ProjectVisibility,
} from "@/lib/ui-preferences/definitions";
import { cn } from "@/lib/utils";
import { CountryValue } from "@/ui-sdk/country-value";
import { DateValue, Count } from "@/ui-sdk/data-value";
import { EmptyState } from "@/ui-sdk/empty-state";
import { EntityIcon } from "@/ui-sdk/entity-icon";
import { ListButton } from "@/ui-sdk/list-controls";

type Field = keyof ProjectVisibility;
const widths: Record<Field, string> = {
  startDate: "w-[12%]",
  endDate: "w-[12%]",
  country: "w-[16%]",
  settlement: "w-[15%]",
  location: "w-[11%]",
  participants: "w-[16%]",
};
export function useProjectFields(scope: ProjectListScope) {
  const t = useTranslations("projects.list");
  const participants = useParticipationLabel(
    scope === "hosted" ? "participants" : "participations",
  );
  const labels = {
    settlement: t("statusFilter"),
    startDate: t("startDate"),
    endDate: t("endDate"),
    country: t("country"),
    location: t("location"),
    participants,
  };
  return projectVisibilityColumns.map((id) => ({ id, label: labels[id] }));
}
type Fields = ReturnType<typeof useProjectFields>;
type ItemProps = { row: ProjectListRow; fields: Fields };

function ProjectName({ row }: { row: ProjectListRow }) {
  return (
    <Link
      href={spaProjectPath(row.id)}
      prefetch={false}
      className="font-semibold wrap-anywhere text-foreground after:absolute after:inset-0 hover:text-primary focus-visible:after:ring-2 focus-visible:after:ring-ring"
    >
      {row.name}
    </Link>
  );
}

function FieldValue({
  row,
  id,
  label,
}: {
  row: ProjectListRow;
  id: Field;
  label: string;
}) {
  switch (id) {
    case "settlement":
      return <ProjectStatusPill status={row.status} compact />;
    case "startDate":
    case "endDate":
      return <DateValue value={row[id]} />;
    case "location":
      return row.location || "—";
    case "country":
      return <CountryValue code={row.country} fallback={row.country} />;
    case "participants":
      return (
        <Link
          prefetch={false}
          href={spaProjectPeoplePath(row.id)}
          className="relative inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-lg px-1 text-xs font-medium text-primary hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
        >
          <EntityIcon entity="participants" className="size-4 shrink-0" />
          {label}
        </Link>
      );
  }
}
function ProjectCard({ row, fields }: ItemProps) {
  return (
    <li
      data-project-id={row.id}
      className="relative flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-4 text-sm hover:border-primary/60"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="min-w-32 flex-1">
          <ProjectName row={row} />
        </h3>
        {fields.some((f) => f.id === "settlement") && (
          <ProjectStatusPill status={row.status} compact />
        )}
      </div>
      <dl className="grid grid-cols-2 gap-3">
        {fields
          .filter((f) => f.id !== "settlement" && f.id !== "participants")
          .map((field) => (
            <div key={field.id} className="min-w-0 wrap-anywhere">
              <dt className="mb-1 text-xs text-muted-foreground">
                {field.label}
              </dt>
              <dd>
                <FieldValue row={row} {...field} />
              </dd>
            </div>
          ))}
      </dl>
      {fields
        .filter((f) => f.id === "participants")
        .map((field) => (
          <div
            key={field.id}
            className="mt-auto -mb-2.5 flex justify-end border-t border-border pt-1.5 [&>a]:-me-1"
          >
            <FieldValue row={row} {...field} />
          </div>
        ))}
    </li>
  );
}
function ProjectRow({ row, fields }: ItemProps) {
  return (
    <tr
      data-project-id={row.id}
      className="relative border-t border-border hover:bg-accent"
    >
      <th scope="row" className="px-3 py-4 text-start">
        <ProjectName row={row} />
      </th>
      {fields.map((field) => (
        <td
          key={field.id}
          className={cn(
            "px-2 py-3 wrap-anywhere **:data-status:whitespace-normal",
            (field.id === "startDate" || field.id === "endDate") && "text-end",
          )}
        >
          <FieldValue row={row} {...field} />
        </td>
      ))}
    </tr>
  );
}
type Sorting = {
  order: ProjectListState["sort"];
  onSort: (order: ProjectListState["sort"]) => void;
};

function ProjectColumn({
  id,
  label,
  order,
  onSort,
}: { id: Field | "name"; label: string } & Sorting) {
  const t = useTranslations("projects.list");
  if (id === "participants")
    return (
      <th
        scope="col"
        className={cn(
          "px-2 py-3 text-start font-medium wrap-anywhere",
          widths[id],
        )}
      >
        {label}
      </th>
    );
  const field = id === "settlement" ? "status" : id;
  const index = order.findIndex((rule) => rule.field === field);
  const rule = order[index];
  const ascending = rule?.direction === "asc";
  const direction = ascending ? "ascending" : "descending";
  const description = rule
    ? t("sortHeaderActive", {
        field: label,
        direction: t(direction),
        priority: index + 1,
      })
    : t("sortHeaderInactive", { field: label });
  function sort() {
    if (!rule) {
      onSort([...order, { field, direction: "asc" }]);
      return;
    }
    onSort(
      order.map((item) =>
        item.field === field
          ? { field, direction: ascending ? "desc" : "asc" }
          : item,
      ),
    );
  }
  return (
    <th
      scope="col"
      aria-sort={index === 0 ? direction : undefined}
      className={cn("p-0 text-start font-medium", id !== "name" && widths[id])}
    >
      <ListButton
        data-testid={`register-sort-${field}`}
        data-priority={rule ? index + 1 : undefined}
        data-direction={rule?.direction}
        aria-label={description}
        title={description}
        onClick={sort}
        className={cn(
          "min-h-11 w-full justify-start gap-1 rounded-none border-0 py-2 ps-2 pe-1 text-start text-muted-foreground hover:bg-accent hover:text-primary focus-visible:ring-inset",
          id === "name" && "ps-3",
          rule && "text-primary",
        )}
      >
        <span className="min-w-0 wrap-anywhere">{label}</span>
        <SortIndicator priority={index + 1} descending={!ascending} />
      </ListButton>
    </th>
  );
}

function ProjectCounts({ data }: { data: ProjectListData }) {
  const t = useTranslations("projects.list");
  const { filtered, whole } = data.metrics;
  return (
    <div
      className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted-foreground"
      aria-live="polite"
      data-testid="register-counts"
      data-project-count={whole.projectCount}
    >
      <span>
        {t("showingCount", {
          shown: data.rows.length,
          total: filtered.projectCount,
        })}
      </span>
      {whole.projectCount !== filtered.projectCount && (
        <span>{t("metrics.projectsTotal", { count: whole.projectCount })}</span>
      )}
      {data.scope === "hosted" && (
        <span>
          {data.metrics.filtered.partnerOrganizationCount ===
          data.metrics.whole.partnerOrganizationCount
            ? t("metrics.partners")
            : t("metrics.partnersTotal", {
                count: data.metrics.whole.partnerOrganizationCount,
              })}
          : <Count value={data.metrics.filtered.partnerOrganizationCount} />
        </span>
      )}
    </div>
  );
}

export function ProjectResults({
  order,
  onSort,
  scope,
  data,
  visibility,
  page,
}: {
  scope: ProjectListScope;
  data: ProjectListData | undefined;
  visibility: ProjectVisibility;
  page: (cursor: string) => void;
} & Sorting) {
  const t = useTranslations("projects.list");
  const fields = useProjectFields(scope).filter(
    (f) => visibility[f.id] !== false,
  );
  return (
    <div className="space-y-3">
      {data ? (
        <ProjectCounts data={data} />
      ) : (
        <div aria-hidden className="h-4 w-48 rounded-sm bg-muted" />
      )}
      {data?.metrics.whole.projectCount === 0 ? (
        <div data-testid="projects-empty">
          <EmptyState
            icon={<EntityIcon entity="project" />}
            title={t("emptyTitle")}
          >
            {scope === "hosted" && <NewProjectButton source="empty" />}
          </EmptyState>
        </div>
      ) : data?.rows.length === 0 ? (
        <div data-testid="projects-no-match">
          <EmptyState
            icon={<EntityIcon entity="project" />}
            title={t("noMatch")}
          />
        </div>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-xl border border-border bg-card @4xl/content:block">
            <table
              aria-label={t("label")}
              className="w-full table-fixed text-start text-sm"
            >
              <thead className="bg-muted/60 text-xs text-muted-foreground">
                <tr>
                  <ProjectColumn
                    id="name"
                    label={t("project")}
                    order={order}
                    onSort={onSort}
                  />
                  {fields.map((field) => (
                    <ProjectColumn
                      key={field.id}
                      {...field}
                      order={order}
                      onSort={onSort}
                    />
                  ))}
                </tr>
              </thead>
              <tbody>
                {data?.rows.map((row) => (
                  <ProjectRow key={row.id} row={row} fields={fields} />
                ))}
              </tbody>
            </table>
          </div>
          {!data ? (
            <ProjectResultsSkeleton />
          ) : (
            <ul className="grid gap-3 @2xl/content:grid-cols-2 @4xl/content:hidden">
              {data.rows.map((row) => (
                <ProjectCard key={row.id} row={row} fields={fields} />
              ))}
            </ul>
          )}
        </>
      )}
      {data && (data.previousCursor || data.nextCursor) && (
        <div className="flex flex-wrap justify-end gap-2">
          <ListButton
            disabled={!data.previousCursor}
            onClick={() => data.previousCursor && page(data.previousCursor)}
          >
            <ChevronLeftIcon aria-hidden />
            {t("previousPage")}
          </ListButton>
          <ListButton
            disabled={!data.nextCursor}
            onClick={() => data.nextCursor && page(data.nextCursor)}
          >
            {t("nextPage")}
            <ChevronRightIcon aria-hidden />
          </ListButton>
        </div>
      )}
    </div>
  );
}
