"use client";
import { useLocale, useTranslations } from "@greendex/i18n/client";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { parseAsString, parseAsStringLiteral, useQueryState } from "nuqs";

import { spaProjectPath } from "@/app/paths";
import { ProjectListRowsSkeleton } from "@/features/projects/components/spa/project-context-list-skeleton";
import { getProjectAvailableScopesQueryOptions } from "@/features/projects/list-query-options";
import {
  PROJECT_STATUSES,
  type ProjectListRow,
  type ProjectListInput,
  type ProjectListData,
} from "@/features/projects/types";
import { useDebouncedSearchDraft } from "@/hooks/use-debounced-search-draft";
import { Link, usePathname } from "@/lib/i18n/routing";
import { orpcQuery } from "@/lib/orpc/orpc";
import { cn } from "@/lib/utils";
import { CountryValue } from "@/ui-sdk/country-value";
import { Count } from "@/ui-sdk/data-value";
import { EntityIcon } from "@/ui-sdk/entity-icon";
import { FilterSelect } from "@/ui-sdk/filter-select";
import { motionInput } from "@/ui-sdk/interaction-motion";
import { ListSearch, ListButton } from "@/ui-sdk/list-controls";

import motion from "@/ui-sdk/motion.module.css";

const SORT_KEYS = ["name", "status"] as const;

function useShortcuts() {
  const locale = useLocale();

  const [search, setSearch] = useQueryState("q", parseAsString.withDefault(""));
  const draft = useDebouncedSearchDraft({
    urlSearch: search,
    push: (value) => void setSearch(value || null),
  });
  const [status, setStatus] = useQueryState(
    "status",
    parseAsStringLiteral(PROJECT_STATUSES),
  );
  const [sort, setSort] = useQueryState(
    "sort",
    parseAsStringLiteral(SORT_KEYS).withDefault("name"),
  );
  const scopes = useQuery({
    ...getProjectAvailableScopesQueryOptions(),
    throwOnError: true,
  });
  const options = {
    initialPageParam: undefined,
    input: (cursor: string | undefined): ProjectListInput => ({
      cursor,
      pageSize: 100,
      search: search.trim() || undefined,
      status: status ? [status] : [...PROJECT_STATUSES],
      sort:
        sort === "status"
          ? [
              { field: "status", direction: "asc" },
              { field: "name", direction: "asc" },
            ]
          : [{ field: "name", direction: "asc" }],
    }),
    getNextPageParam: (page: ProjectListData) => page.nextCursor,
    meta: { costTrackerORPC: true },
    throwOnError: true,
  };
  const hosted = useInfiniteQuery(
    orpcQuery.projects.listHosted.infiniteOptions({
      ...options,
      enabled: Boolean(scopes.data?.hosted),
    }),
  );
  const partner = useInfiniteQuery(
    orpcQuery.projects.listPartner.infiniteOptions({
      ...options,
      enabled: Boolean(scopes.data?.partner),
    }),
  );
  const loading = scopes.isPending || hosted.isLoading || partner.isLoading;
  const pages = [
    ...(scopes.data?.hosted ? (hosted.data?.pages ?? []) : []),
    ...(scopes.data?.partner ? (partner.data?.pages ?? []) : []),
  ];
  const rows = pages.flatMap((page) =>
    page.rows.map((row) => ({ row, scope: page.scope })),
  );
  const collator = new Intl.Collator(locale, { sensitivity: "base" });
  rows.sort(({ row: a }, { row: b }) => {
    if (sort === "status" && a.status !== b.status)
      return (
        PROJECT_STATUSES.indexOf(a.status) - PROJECT_STATUSES.indexOf(b.status)
      );
    return collator.compare(a.name, b.name);
  });
  const total =
    (hosted.data?.pages[0]?.metrics.filtered.projectCount ?? 0) +
    (partner.data?.pages[0]?.metrics.filtered.projectCount ?? 0);
  return {
    rows,
    loading,
    total,
    hosted,
    partner,
    status,
    setStatus,
    sort,
    setSort,
    draft,
    search,
  };
}
export function ProjectContextList({ title }: { title: string }) {
  const t = useTranslations("projects.list");
  const pathname = usePathname();
  const {
    rows,
    loading,
    total,
    hosted,
    partner,
    status,
    setStatus,
    sort,
    setSort,
    draft,
    search,
  } = useShortcuts();
  return (
    <div {...motionInput} className="flex h-full min-h-0 flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 px-4">
        <EntityIcon entity="project" className="size-4 text-muted-foreground" />
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">{title}</h2>
        {!loading && (
          <span
            data-testid="project-list-count"
            className="rounded-full bg-muted px-2 text-muted-foreground"
          >
            <Count value={total} />
          </span>
        )}
      </header>
      <div className="shrink-0 space-y-2 px-3 pb-3">
        <ListSearch
          label={t("searchPlaceholder")}
          clearLabel={t("clearSearch")}
          value={draft.draft}
          onChange={draft.onChange}
          testId="project-list-search"
        />
        <div className="flex items-stretch gap-1.5">
          <FilterSelect
            ariaLabel={t("statusFilter")}
            testId="project-list-status"
            className="h-auto min-h-8 min-w-0 flex-1 py-1 text-start wrap-anywhere"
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
            className="h-auto min-h-8 min-w-0 flex-1 py-1 text-start wrap-anywhere"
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

      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        {loading ? (
          <ProjectListRowsSkeleton />
        ) : rows.length === 0 ? (
          <p className="px-2.5 py-6 text-sm text-muted-foreground">
            {t(search || status ? "noMatch" : "emptyDescription")}
          </p>
        ) : (
          <ul className="divide-y divide-border/60">
            {rows.map(({ row, scope }) => {
              const href = spaProjectPath(row.id);
              const current =
                pathname === href || pathname.startsWith(href + "/");
              return (
                <li key={scope + row.id} className="py-1">
                  <Link
                    href={href}
                    prefetch={false}
                    aria-current={current ? "page" : undefined}
                    data-testid="project-list-row"
                    data-scope={scope}
                    data-active={current ? "true" : undefined}
                    className={cn(
                      motion.listRow,
                      "flex flex-col gap-1.5 rounded-lg px-2.5 py-2 no-underline hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring data-active:bg-primary/10",
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="flex-1 truncate text-sm font-semibold text-foreground"
                        title={row.name}
                      >
                        {row.name}
                      </span>
                      <StatusDot status={row.status} />
                    </span>
                    <span className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                      <CountryValue
                        truncate
                        code={row.country}
                        place={row.location}
                        fallback={row.country}
                      />
                      <span className="ms-auto shrink-0 rounded-md border border-border px-1.5 py-0.5 text-[0.6875rem] leading-tight text-muted-foreground">
                        {t(scope === "hosted" ? "hostRole" : "partnerRole")}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        {(hosted.hasNextPage || partner.hasNextPage) && (
          <ListButton
            className="w-full"
            disabled={hosted.isFetching || partner.isFetching}
            onClick={() => {
              if (hosted.hasNextPage) void hosted.fetchNextPage();
              if (partner.hasNextPage) void partner.fetchNextPage();
            }}
          >
            {t("loadMore")}
          </ListButton>
        )}
      </div>
    </div>
  );
}
const STATUS_STYLES: Record<ProjectListRow["status"], string> = {
  open: "bg-primary",
  ready: "bg-success",
  archived: "bg-muted-foreground",
};

function StatusDot({ status }: { status: ProjectListRow["status"] }) {
  const t = useTranslations("projects.list");
  const label = t(`status.${status}`);
  return (
    <span
      title={label}
      data-status={status}
      className={cn("size-2 shrink-0 rounded-full", STATUS_STYLES[status])}
    >
      <span className="sr-only">{label}</span>
    </span>
  );
}
