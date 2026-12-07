"use client";

import { useTranslations } from "@greendex/i18n/client";
import { useQuery } from "@tanstack/react-query";
import { ChevronDownIcon, SearchIcon, XIcon } from "lucide-react";
import { parseAsString, parseAsStringLiteral, useQueryState } from "nuqs";
import { useMemo } from "react";

import { EntityIcon } from "@/components/entity-icon";
import { PROJECT_STATUSES, type ProjectListRow } from "@/features/projects/types";
import { Link, usePathname } from "@/lib/i18n/routing";
import { orpcQuery } from "@/lib/orpc/orpc";
import { cn } from "@/lib/utils";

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
        <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-1.5 focus-within:border-ring">
          <SearchIcon
            aria-hidden="true"
            className="size-3.5 shrink-0 text-muted-foreground"
          />
          <input
            type="search"
            value={search}
            aria-label={t("searchPlaceholder")}
            placeholder={t("searchPlaceholder")}
            data-testid="project-list-search"
            onChange={function (event) {
              void setSearch(event.target.value || null);
            }}
            className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
          />
          {search ? (
            <button
              type="button"
              aria-label={t("filters")}
              onClick={function () {
                void setSearch(null);
              }}
              className="rounded-sm p-0.5 text-muted-foreground hover:text-foreground"
            >
              <XIcon aria-hidden="true" className="size-3.5" />
            </button>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5">
          <FilterSelect
            ariaLabel={t("statusFilter")}
            testId="project-list-status"
            grow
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
        {rows.map(function (row) {
          const href = `/app/projects/${row.id}`;
          const current = pathname === href;

          return (
            <li key={row.id}>
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                data-testid="project-list-row"
                data-active={current ? "true" : undefined}
                className={cn(
                  "flex flex-col gap-1 rounded-lg px-2.5 py-2 transition-colors",
                  "hover:bg-accent",
                  "data-active:bg-accent",
                  "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                )}
              >
                <span className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
                    {row.name}
                  </span>
                </span>
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <StatusDot status={row.status} />
                  <span className="truncate">{t(`status.${row.status}`)}</span>
                  <span className="truncate">
                    · {row.location ?? row.country}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
        {rows.length === 0 && !projects.isPending ? (
          <li className="px-2.5 py-6 text-sm text-muted-foreground">
            {t("emptyDescription")}
          </li>
        ) : null}
      </ul>
    </div>
  );
}

function FilterSelect<T extends string>({
  ariaLabel,
  testId,
  value,
  options,
  onChange,
  grow,
}: {
  ariaLabel: string;
  testId: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  grow?: boolean;
}) {
  return (
    <span
      className={cn(
        "relative flex min-w-0 items-center",
        grow ? "flex-1" : "w-35 shrink-0",
      )}
    >
      <select
        aria-label={ariaLabel}
        data-testid={testId}
        value={value}
        onChange={function (event) {
          onChange(event.target.value as T);
        }}
        className="w-full min-w-0 cursor-pointer appearance-none truncate rounded-lg border border-border bg-card py-1 pr-6 pl-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        {options.map(function (option) {
          return (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          );
        })}
      </select>
      <ChevronDownIcon
        aria-hidden="true"
        className="pointer-events-none absolute right-1.5 size-3.5 text-muted-foreground"
      />
    </span>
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
