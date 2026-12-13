"use client";
import { useTranslations } from "@greendex/i18n/client";
import { useDateFormat } from "@greendex/i18n/datetime/client";
import { useQuery, useQueries } from "@tanstack/react-query";
import {
  ArrowDownWideNarrowIcon,
  Columns3Icon,
  RefreshCwIcon,
  SlidersHorizontalIcon,
} from "lucide-react";
import { useQueryStates } from "nuqs";
import { useEffect, useState } from "react";

import { useReadyOrganizationContext } from "@/features/organizations/organization-switch";
import { isStaffOrganizationRole } from "@/features/organizations/staff-eligibility";
import {
  ProjectFilters,
  type UpdateRegister,
} from "@/features/projects/components/spa/project-filters";
import {
  OrderSummary,
  ProjectOrder,
} from "@/features/projects/components/spa/project-order";
import { ProjectRegisterSkeleton } from "@/features/projects/components/spa/project-register-skeleton";
import {
  ProjectResults,
  useProjectFields,
} from "@/features/projects/components/spa/project-results";
import {
  getProjectAvailableScopesQueryOptions,
  getProjectListQueryOptions,
  isDefaultProjectStatusSelection,
  normalizeProjectListState,
  projectListParsers,
  resolveProjectListState,
} from "@/features/projects/list-query-options";
import {
  PROJECT_LIST_SCOPES,
  PROJECT_PAGE_SIZES,
  type ProjectListScopeAvailability,
} from "@/features/projects/types";
import { useDebouncedSearchDraft } from "@/hooks/use-debounced-search-draft";
import { getORPCErrorPresentation } from "@/lib/orpc/error-message";
import { writePreference } from "@/lib/ui-preferences/browser";
import {
  projectVisibilityPreference,
  type ProjectVisibility,
} from "@/lib/ui-preferences/definitions";
import { Count } from "@/ui-sdk/data-value";
import { EmptyState } from "@/ui-sdk/empty-state";
import { EntityIcon } from "@/ui-sdk/entity-icon";
import { FilterSelect } from "@/ui-sdk/filter-select";
import { motionInput } from "@/ui-sdk/interaction-motion";
import { ListButton, ListChoice, ListSearch } from "@/ui-sdk/list-controls";
import { useSwitchingPanel } from "@/ui-sdk/use-switching-panel";

type Preference = { accountKey: string; visibility: ProjectVisibility };
export function ProjectRegister({ preference }: { preference: Preference }) {
  const scopes = useQuery({
    ...getProjectAvailableScopesQueryOptions(),
    throwOnError: true,
  });
  if (!scopes.data) return <ProjectRegisterSkeleton />;
  if (!scopes.data.hosted && !scopes.data.partner) return <EmptyRegister />;
  return <AvailableRegister scopes={scopes.data} preference={preference} />;
}

function EmptyRegister() {
  const t = useTranslations("projects.list");
  const context = useReadyOrganizationContext({ allowBackgroundRefetch: true });
  const staff = isStaffOrganizationRole(context?.role);
  return (
    <div data-testid={staff ? "projects-empty" : "projects-unavailable"}>
      <EmptyState
        icon={<EntityIcon entity="project" />}
        title={t("emptyTitle")}
        description={t("emptyDescription")}
      />
    </div>
  );
}

function useRegister(scopes: ProjectListScopeAvailability) {
  const [url, setUrl] = useQueryStates(projectListParsers, {
    history: "push",
    shallow: true,
    urlKeys: { status: "statuses", sort: "order" },
  });
  const requested = normalizeProjectListState(url);
  const { scope: resolved, state } = resolveProjectListState(requested, scopes);
  // ProjectRegister renders this hook only after confirming at least one scope.
  const scope = resolved ?? "hosted";
  const update: UpdateRegister = (patch) => {
    setNotice(null);
    void setUrl({ ...patch, cursor: null });
  };
  const search = useDebouncedSearchDraft({
    urlSearch: url.search,
    push: (value) => update({ search: value }),
  });
  const [notice, setNotice] = useState<"cursor" | "scope" | null>(null);

  const [query] = useQueries({
    queries: [getProjectListQueryOptions(scope, state)],
  });
  const invalidCursor =
    Boolean(state.cursor) &&
    query.isError &&
    getORPCErrorPresentation(query.error).key === "INVALID_PROJECT_CURSOR";

  useEffect(() => {
    const fallback = url.scope && url.scope !== scope;
    if (!fallback && !(url.cursor && !requested.cursor) && !invalidCursor) return;
    void setUrl({ scope, cursor: null }, { history: "replace" }).then(() =>
      setNotice(fallback ? "scope" : "cursor"),
    );
  }, [invalidCursor, url.scope, scope, url.cursor, requested.cursor, setUrl]);
  function page(cursor: string) {
    setNotice(null);
    void setUrl({ cursor });
  }
  const activePartners =
    scope === "hosted" ? state.partnerOrganizationIds.length : 0;
  const filterCount = [
    url.dateFrom,
    url.dateTo,
    activePartners,
    !isDefaultProjectStatusSelection(state.status),
  ].filter(Boolean).length;
  const clear = () => {
    search.resetDraft("");
    update({
      search: null,
      dateFrom: null,
      dateTo: null,
      status: null,
      partnerOrganizationIds: null,
    });
  };

  return {
    url,
    state,
    scope,
    query,
    notice,
    update,
    page,
    search,
    filterCount,
    activePartners,
    clear,
    invalidCursor,
  };
}
function AvailableRegister({
  scopes,
  preference,
}: {
  scopes: ProjectListScopeAvailability;
  preference: Preference;
}) {
  const {
    url,
    state,
    scope,
    query,
    notice,
    update,
    page,
    search,
    filterCount,
    activePartners,
    clear,
    invalidCursor,
  } = useRegister(scopes);
  const t = useTranslations("projects.list");
  const format = useDateFormat();
  const {
    panel,
    closing,
    ref: panelRef,
    toggle,
  } = useSwitchingPanel<"filters" | "sort" | "fields">();
  const [visibility, setVisibility] = useState(preference.visibility);
  const fields = useProjectFields(scope);
  function persist(next: ProjectVisibility) {
    setVisibility(next);
    writePreference(projectVisibilityPreference(preference.accountKey), next);
  }
  const tools = [
    {
      id: "filters",
      label: t("filters"),
      icon: SlidersHorizontalIcon,
      count: filterCount,
    },
    {
      id: "sort",
      label: t("sort"),
      icon: ArrowDownWideNarrowIcon,
      count: state.sort.length,
    },
    { id: "fields", label: t("fields"), icon: Columns3Icon, count: 0 },
  ] as const;
  return (
    <section
      {...motionInput}
      data-testid="projects-index"
      className="@container/content mx-auto max-w-384 px-3 py-4 sm:px-5 lg:px-6"
    >
      <header className="mb-4 flex min-h-9 flex-wrap items-center gap-2 pe-8">
        <h1 className="me-auto text-xl font-semibold tracking-tight">
          {t("metrics.projects")}
        </h1>
        {query.dataUpdatedAt > 0 && (
          <span className="hidden text-xs text-muted-foreground @xl/content:inline">
            {query.isFetching
              ? t("refreshing")
              : t("updatedAt", {
                  time: format.format(query.dataUpdatedAt, "time.seconds"),
                })}
          </span>
        )}
        <ListButton
          aria-label={t("refresh")}
          aria-busy={query.isFetching}
          className="disabled:opacity-100"
          title={t("refresh")}
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
        >
          <RefreshCwIcon
            aria-hidden
            className={
              query.isFetching
                ? "text-primary motion-safe:animate-spin"
                : undefined
            }
          />
        </ListButton>
      </header>
      <div className="mb-5 rounded-xl border border-border bg-card p-3 @xl/content:p-4">
        <div aria-label={t("relationship")} className="flex flex-wrap gap-1">
          {PROJECT_LIST_SCOPES.map((value) => (
            <ListButton
              key={value}
              data-testid={`register-${value}`}
              aria-pressed={scope === value}
              disabled={!scopes[value]}
              title={
                !scopes[value]
                  ? t(
                      value === "hosted"
                        ? "noHostedProjects"
                        : "noPartnerProjects",
                    )
                  : undefined
              }
              onClick={() => update({ scope: value })}
            >
              {t(value)}
            </ListButton>
          ))}
        </div>
        <div className="my-3 flex flex-col gap-2 @2xl/content:flex-row @2xl/content:flex-wrap">
          <ListSearch
            label={t("searchPlaceholder")}
            clearLabel={t("clearSearch")}
            value={search.draft}
            onChange={search.onChange}
            testId="register-search"
            className="@2xl/content:basis-48"
          />
          <div className="flex flex-wrap items-center gap-1">
            {tools.map(({ id, label, icon: Icon, count }) => (
              <ListButton
                key={id}
                className="px-1.5 @md/content:px-2.5"
                data-testid={`register-${id}`}
                aria-expanded={!closing && panel === id}
                aria-label={label}
                title={label}
                onClick={() => toggle(id)}
              >
                <Icon aria-hidden />
                <span
                  className={
                    id === "fields" ? "hidden @4xl/content:inline" : undefined
                  }
                >
                  {label}
                </span>
                {id !== "fields" && (
                  <span className={count ? undefined : "invisible"}>
                    <Count value={count} />
                  </span>
                )}
              </ListButton>
            ))}
            <FilterSelect
              ariaLabel={t("perPage")}
              testId="register-size"
              className="ms-auto h-9 font-mono"
              value={String(state.pageSize)}
              options={PROJECT_PAGE_SIZES.map((value) => ({
                value: String(value),
                label: String(value),
              }))}
              onChange={(next) =>
                update({
                  pageSize: PROJECT_PAGE_SIZES.find(
                    (size) => String(size) === next,
                  ),
                })
              }
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
          <span>
            {state.status.map((status) => t(`status.${status}`)).join(" · ")}
          </span>
          {(url.dateFrom || url.dateTo) && (
            <span>
              {url.dateFrom ? format.format(url.dateFrom, "date.medium") : "…"} –{" "}
              {url.dateTo ? format.format(url.dateTo, "date.medium") : "…"}
            </span>
          )}
          {activePartners > 0 && (
            <span>
              {t("partnerOrganizations")}: <Count value={activePartners} />
            </span>
          )}
          <OrderSummary order={state.sort} />
        </div>
        {panel && (
          <div
            ref={panelRef}
            inert={closing}
            className="flow-root"
            data-testid="register-panel"
          >
            <div key={panel} className="mt-3 border-t border-border pt-3">
              {panel === "filters" && (
                <ProjectFilters
                  state={state}
                  url={url}
                  update={update}
                  clear={clear}
                  canClear={
                    filterCount > 0 || Boolean(search.draft || url.search)
                  }
                />
              )}
              {panel === "sort" && (
                <ProjectOrder
                  order={state.sort}
                  change={(sort) => update({ sort })}
                />
              )}
              {panel === "fields" && (
                <div className="flex flex-wrap gap-2">
                  {fields.map(({ id, label }) => (
                    <ListChoice
                      key={id}
                      checked={visibility[id] !== false}
                      onChange={(checked) => {
                        const next = { ...visibility };
                        if (checked) delete next[id];
                        else next[id] = false;
                        persist(next);
                      }}
                    >
                      {label}
                    </ListChoice>
                  ))}
                  <ListButton onClick={() => persist({})}>
                    {t("resetColumns")}
                  </ListButton>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      {notice && (
        <p aria-live="polite" className="mb-3 text-sm">
          {notice === "cursor"
            ? t("invalidCursor.description")
            : t(scope === "hosted" ? "noPartnerProjects" : "noHostedProjects")}
        </p>
      )}
      {query.isError && !invalidCursor ? (
        <div role="alert" className="text-sm">
          {getORPCErrorPresentation(query.error).text}{" "}
          <ListButton onClick={() => void query.refetch()}>
            {t("refresh")}
          </ListButton>
        </div>
      ) : (
        <ProjectResults
          scope={scope}
          order={state.sort}
          onSort={(sort) => update({ sort })}
          data={query.data}
          visibility={visibility}
          page={page}
        />
      )}
    </section>
  );
}
