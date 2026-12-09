"use client";

import { useTranslations } from "@greendex/i18n/client";
import { useQuery } from "@tanstack/react-query";
import { Input, InputClear, InputGroup } from "@ui-sdk/react/input";
import { SearchIcon, XIcon } from "lucide-react";
import { parseAsString, parseAsStringLiteral, useQueryState } from "nuqs";
import { useMemo } from "react";

import { PROJECT_STATUSES, type ProjectListRow } from "@/features/projects/types";
import { Link, usePathname } from "@/lib/i18n/routing";
import { orpcQuery } from "@/lib/orpc/orpc";
import { cn } from "@/lib/utils";
import { EntityIcon } from "@/ui-sdk/entity-icon";
import { FilterSelect } from "@/ui-sdk/filter-select";

import motion from "@/ui-sdk/motion.module.css";

const SORT_KEYS = ["name", "status"] as const;

/**
 * The Project list of the Projekte destination.
 *
 * The filter bar is part of this component and holds no Suspense boundary: its
 * controls update the URL immediately and the rows follow, so typing never
 * shows a loading state. Rows keep their place while the query refetches.
 */
export function ProjectContextList({ title }: { title: string }) {
  const t = useTranslations("projects.list");
  const pathname = usePathname();
  const [search, setSearch] = useQueryState("q", parseAsString.withDefault(""));
  const [status, setStatus] = useQueryState(
    "status",
    parseAsStringLiteral(PROJECT_STATUSES),
  );
  const [sort, setSort] = useQueryState(
    "sort",
    parseAsStringLiteral(SORT_KEYS).withDefault("name"),
  );

  const projects = useQuery(
    orpcQuery.projects.listHosted.queryOptions({
      input: { pageSize: 25 },
      meta: { costTrackerORPC: true },
    }),
  );

  const rows = useMemo(
    function () {
      const source = projects.data?.rows ?? [];
      const needle = search.trim().toLowerCase();
      const filtered = source.filter(function (row) {
        if (status && row.status !== status) return false;
        if (!needle) return true;
        return row.name.toLowerCase().includes(needle);
      });
      return [...filtered].sort(function (a, b) {
        if (sort === "status") return a.status.localeCompare(b.status);
        return a.name.localeCompare(b.name);
      });
    },
    [projects.data, search, status, sort],
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 px-4">
        <EntityIcon entity="project" className="size-4 text-muted-foreground" />
        <h1 className="min-w-0 flex-1 truncate text-sm font-semibold">{title}</h1>
        {projects.isSuccess ? (
          <span
            data-testid="project-list-count"
            className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums"
          >
            {rows.length}
          </span>
        ) : null}
      </header>

      <div className="shrink-0 space-y-2 px-3 pb-3">
        <InputGroup className="flex items-center gap-1.5 rounded-lg border border-border bg-card px-2 py-1 focus-within:border-ring">
          <SearchIcon
            aria-hidden="true"
            className="size-3.5 shrink-0 text-muted-foreground"
          />
          <Input
            value={search}
            aria-label={t("searchPlaceholder")}
            placeholder={t("searchPlaceholder")}
            data-testid="project-list-search"
            onValueChange={function (value) {
              void setSearch(value || null);
            }}
            className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
          />
          <InputClear
            aria-label={t("filters")}
            className="rounded-sm p-0.5 text-muted-foreground hover:text-foreground data-hidden:hidden"
          >
            <XIcon aria-hidden="true" className="size-3.5" />
          </InputClear>
        </InputGroup>

        <div className="flex items-center gap-1.5">
          <FilterSelect
            ariaLabel={t("statusFilter")}
            testId="project-list-status"
            className="min-w-0 flex-1"
            value={status ?? "all"}
            onChange={function (next) {
              void setStatus(next === "all" ? null : next);
            }}
            options={[
              { value: "all", label: t("statusAll") },
              ...PROJECT_STATUSES.map(function (value) {
                return { value, label: t(`status.${value}`) };
              }),
            ]}
          />
          <FilterSelect
            ariaLabel={t("sort")}
            testId="project-list-sort"
            className="w-35 shrink-0"
            value={sort}
            onChange={function (next) {
              void setSort(next);
            }}
            options={[
              { value: "name", label: t("name") },
              { value: "status", label: t("statusFilter") },
            ]}
          />
        </div>
      </div>

      <ul className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        {projects.isPending ? <ProjectListRowsSkeleton /> : null}
        {projects.isSuccess && rows.length === 0 ? (
          <li className="px-2.5 py-6 text-sm text-muted-foreground">
            {t("emptyDescription")}
          </li>
        ) : null}
        {projects.isPending
          ? null
          : rows.map(function (row) {
              const href = "/app/projects/" + row.id;
              const current = pathname === href;

              return (
                <li key={row.id}>
                  <Link
                    href={href}
                    aria-current={current ? "page" : undefined}
                    data-testid="project-list-row"
                    data-active={current ? "true" : undefined}
                    className={cn(
                      motion.listRow,
                      "flex flex-col gap-1 rounded-lg px-2.5 py-2",
                      "hover:bg-accent",
                      "data-active:bg-accent",
                      "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                    )}
                  >
                    <span className="min-w-0 truncate text-sm font-medium text-foreground">
                      {row.name}
                    </span>
                    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <StatusDot status={row.status} />
                      <span className="truncate">
                        {t("status." + row.status)}
                      </span>
                      <span className="truncate">
                        · {row.location ?? row.country}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
      </ul>
    </div>
  );
}

const STATUS_STYLES: Record<ProjectListRow["status"], string> = {
  open: "bg-primary",
  ready: "bg-success",
  archived: "bg-muted-foreground",
};

function StatusDot({ status }: { status: ProjectListRow["status"] }) {
  return (
    <span
      aria-hidden="true"
      className={cn("size-1.5 shrink-0 rounded-full", STATUS_STYLES[status])}
    />
  );
}

/**
 * The list's own loading state: one line pair per real row, so the list does
 * not jump when the query resolves.
 */
export function ProjectListRowsSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div aria-hidden="true" data-testid="project-list-skeleton">
      {Array.from({ length: rows }, function (_, index) {
        return (
          <div key={index} className="flex flex-col gap-1 px-2.5 py-2">
            <span className="h-4 w-40 rounded-sm bg-muted motion-safe:animate-pulse" />
            <span className="h-3 w-24 rounded-sm bg-muted motion-safe:animate-pulse" />
          </div>
        );
      })}
    </div>
  );
}
