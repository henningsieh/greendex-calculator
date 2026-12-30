"use client";

import { useFormatter, useTranslations } from "@greendex/i18n/client";
import { useDateFormat } from "@greendex/i18n/datetime/client";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useQueryStates } from "nuqs";

import { spaClaimReviewPath } from "@/app/paths";
import { ClaimStatusRow } from "@/features/claims/components/spa/claim-status-row";
import {
  claimQueueParsers,
  getClaimQueueQueryOptions,
  normalizeClaimQueueState,
} from "@/features/claims/queue-query-options";
import type { ClaimQueueSort } from "@/features/claims/types";
import { LoadError } from "@/features/participations/components/spa/panel-controls";
import { openWorkPanel } from "@/features/shell/components/panel-controls";
import { useDebouncedSearchDraft } from "@/hooks/use-debounced-search-draft";
import { Link } from "@/lib/i18n/routing";
import { cn } from "@/lib/utils";
import { Count } from "@/ui-sdk/data-value";
import { FilterSelect } from "@/ui-sdk/filter-select";
import { ListButton, ListSearch } from "@/ui-sdk/list-controls";

import {
  ClaimReviewsRowsSkeleton,
  claimContextClass,
} from "./claim-queue-context-skeleton";

const sortKeys = [
  ["submitted-asc", "submittedAsc"],
  ["submitted-desc", "submittedDesc"],
  ["project-asc", "projectAsc"],
  ["project-desc", "projectDesc"],
  ["partner-asc", "partnerAsc"],
  ["partner-desc", "partnerDesc"],
] as const satisfies readonly (readonly [ClaimQueueSort, string])[];

function paginationDisabled(
  isPlaceholderData: boolean,
  cursor: string | undefined,
) {
  return isPlaceholderData || !cursor;
}

function ClaimQueueEmptyState({
  hasActiveFilters,
  hasEarlierMatches,
  hasNoMatches,
  firstPageDisabled,
  onFirstPage,
  onResetFilters,
}: {
  hasActiveFilters: boolean;
  hasEarlierMatches: boolean;
  hasNoMatches: boolean;
  firstPageDisabled: boolean;
  onFirstPage: () => void;
  onResetFilters: () => void;
}) {
  const t = useTranslations("claims.queue");
  if (hasEarlierMatches) {
    return (
      <div
        data-testid="claim-reviews-empty-page"
        className="space-y-2 px-1 py-3 text-sm text-muted-foreground"
      >
        <p className="font-medium text-foreground">{t("emptyPageTitle")}</p>
        <p>{t("emptyPageDescription")}</p>
        <ListButton
          className="border-border"
          data-testid="claim-reviews-first-page"
          disabled={firstPageDisabled}
          onClick={onFirstPage}
        >
          {t("firstPage")}
        </ListButton>
        {hasActiveFilters && (
          <ListButton
            className="border-border"
            data-testid="claim-reviews-clear-filters"
            onClick={onResetFilters}
          >
            {t("clearFilters")}
          </ListButton>
        )}
      </div>
    );
  }
  return (
    <div
      data-testid={
        hasNoMatches ? "claim-reviews-no-matches" : "claim-reviews-empty"
      }
      className="space-y-2 px-1 py-3 text-sm text-muted-foreground"
    >
      <p className="font-medium text-foreground">
        {hasNoMatches ? t("noMatchesTitle") : t("emptyTitle")}
      </p>
      <p>{hasNoMatches ? t("noMatchesDescription") : t("emptyDescription")}</p>
      {hasActiveFilters && (
        <ListButton
          className="border-border"
          data-testid="claim-reviews-clear-filters"
          onClick={onResetFilters}
        >
          {t("clearFilters")}
        </ListButton>
      )}
    </div>
  );
}

export function ClaimQueueContext({
  partnershipId,
}: {
  partnershipId: string | null;
}) {
  const t = useTranslations("claims.queue");
  const format = useFormatter();
  const dateFormat = useDateFormat();
  const currentSearch = useSearchParams().toString();
  const [urlState, setUrlState] = useQueryStates(claimQueueParsers, {
    history: "push",
    shallow: true,
  });
  const state = normalizeClaimQueueState(urlState);
  const {
    draft: searchDraft,
    onChange: updateSearch,
    resetDraft,
  } = useDebouncedSearchDraft({
    urlSearch: urlState.search,
    push: (search) => void setUrlState({ cursor: null, search }),
  });
  const query = useQuery({
    ...getClaimQueueQueryOptions(state),
    placeholderData: keepPreviousData,
    refetchOnMount: "always",
    staleTime: 0,
  });
  const data = query.data;
  const filtered = data?.metrics.filtered;
  const whole = data?.metrics.whole;
  const rows = data?.rows ?? [];
  const hasRows = rows.length > 0;
  const hasCursor = Boolean(state.cursor);
  const hasActiveFilters = Boolean(state.search || state.partnerOrganizationId);
  const hasNoMatches =
    hasActiveFilters &&
    filtered !== undefined &&
    whole !== undefined &&
    filtered.claimCount === 0 &&
    whole.claimCount > 0;
  const hasEarlierMatches =
    hasCursor && filtered !== undefined && filtered.claimCount > 0;
  const partnerOptions = [
    { value: "all", label: t("allPartners") },
    ...(data?.partnerOptions.map((option) => ({
      value: option.id,
      label: option.name,
    })) ?? []),
  ];
  const sortOptions = sortKeys.map(([sort, labelKey]) => ({
    value: sort,
    label: t(`sort.${labelKey}`),
  }));

  function resetFilters() {
    resetDraft("");
    void setUrlState({
      cursor: null,
      partnerOrganizationId: null,
      search: null,
    });
  }

  function resetCursor() {
    void setUrlState({ cursor: null });
  }

  return (
    <div
      data-shell-region="context"
      data-testid="claim-queue-context"
      className={cn(claimContextClass, partnershipId && "max-md:hidden")}
    >
      <div className="shrink-0 space-y-2.5 p-3">
        <header className="flex items-center justify-between gap-2 px-1">
          <h2 className="text-sm font-semibold">{t("label")}</h2>
          {filtered && (
            <span
              aria-live="polite"
              aria-label={t("showingCount", {
                shown: rows.length,
                total: filtered.claimCount,
              })}
              data-testid="claim-reviews-count"
              data-count={filtered.claimCount}
              className="rounded-full bg-muted px-2 text-xs text-muted-foreground"
            >
              <Count value={filtered.claimCount} />
            </span>
          )}
        </header>
        <ListSearch
          label={t("searchPlaceholder")}
          clearLabel={t("clearFilters")}
          testId="claim-reviews-search"
          value={searchDraft}
          onChange={updateSearch}
        />
        <FilterSelect
          ariaLabel={t("partnerFilter")}
          testId="claim-reviews-partner-filter"
          value={state.partnerOrganizationId ?? "all"}
          options={partnerOptions}
          onChange={(value) =>
            void setUrlState({
              cursor: null,
              partnerOrganizationId: value === "all" ? null : value,
            })
          }
          className="w-full"
        />
        <div className="flex min-w-0 gap-2">
          <FilterSelect<ClaimQueueSort>
            ariaLabel={t("sortLabel")}
            testId="claim-reviews-sort"
            value={state.sort}
            options={sortOptions}
            onChange={(value) => void setUrlState({ cursor: null, sort: value })}
            className="min-w-0 flex-1"
          />
          <FilterSelect
            ariaLabel={t("pageSize")}
            testId="claim-reviews-page-size"
            value={String(state.pageSize)}
            options={[25, 50, 100].map((value) => ({
              value: String(value),
              label: String(value),
            }))}
            onChange={(value) =>
              void setUrlState({
                cursor: null,
                pageSize: Number(value) as 25 | 50 | 100,
              })
            }
            className="w-20 shrink-0"
          />
        </div>
        {filtered && whole && (
          <dl
            data-testid="claim-queue-metrics"
            className="flex flex-wrap gap-x-3 gap-y-1 px-1 text-[0.6875rem] text-muted-foreground"
          >
            {[
              {
                key: "claims",
                label:
                  filtered.claimCount !== whole.claimCount
                    ? t("metrics.claimsTotal", {
                        count: format.number(whole.claimCount),
                      })
                    : t("metrics.claims"),
                filtered: filtered.claimCount,
                whole: whole.claimCount,
              },
              {
                key: "projects",
                label: t("metrics.projects"),
                filtered: filtered.projectCount,
                whole: whole.projectCount,
              },
              {
                key: "partners",
                label: t("metrics.partners"),
                filtered: filtered.partnerOrganizationCount,
                whole: whole.partnerOrganizationCount,
              },
            ].map((metric) => (
              <div
                className="flex items-baseline gap-1"
                data-filtered={metric.filtered}
                data-metric={metric.key}
                data-testid="claim-queue-metric"
                data-whole={metric.whole}
                key={metric.key}
              >
                <dt>{metric.label}</dt>
                <dd className="font-medium text-foreground">
                  {format.number(metric.filtered)}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {query.isError ? (
          <LoadError query={query} />
        ) : !data ? (
          <ClaimReviewsRowsSkeleton />
        ) : !hasRows ? (
          <ClaimQueueEmptyState
            hasActiveFilters={hasActiveFilters}
            hasEarlierMatches={hasEarlierMatches}
            hasNoMatches={hasNoMatches}
            firstPageDisabled={query.isPlaceholderData}
            onFirstPage={resetCursor}
            onResetFilters={resetFilters}
          />
        ) : (
          <>
            <ul className="divide-y divide-border/60">
              {rows.map((row) => (
                <li key={row.partnershipId} className="py-1">
                  <Link
                    aria-current={
                      row.partnershipId === partnershipId ? "page" : undefined
                    }
                    data-partnership-id={row.partnershipId}
                    data-status={row.status}
                    data-testid="claim-review-row"
                    href={spaClaimReviewPath(row.partnershipId, currentSearch)}
                    onClick={(event) => openWorkPanel(event.currentTarget)}
                    className="flex min-w-0 flex-col gap-1.5 rounded-lg p-2 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:bg-primary/10"
                  >
                    <span
                      className="truncate text-sm font-semibold"
                      title={row.projectName}
                    >
                      {row.projectName}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">
                      {row.organizationName}
                    </span>
                    <span className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                      <ClaimStatusRow status={row.status} />
                      <span>
                        {dateFormat.format(row.submittedAt, "date.medium")}
                      </span>
                    </span>
                    <span className="font-mono text-xs text-foreground tabular-nums">
                      {format.number(Number(row.reimbursementAmountEur), {
                        style: "currency",
                        currency: "EUR",
                      })}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex items-center justify-between gap-2 px-1">
              <ListButton
                className="border-border"
                data-testid="claim-reviews-previous-page"
                disabled={paginationDisabled(
                  query.isPlaceholderData,
                  data.previousCursor,
                )}
                onClick={() =>
                  void setUrlState({ cursor: data.previousCursor ?? null })
                }
              >
                {t("previousPage")}
              </ListButton>
              <ListButton
                className="border-border"
                data-testid="claim-reviews-next-page"
                disabled={paginationDisabled(
                  query.isPlaceholderData,
                  data.nextCursor,
                )}
                onClick={() =>
                  void setUrlState({ cursor: data.nextCursor ?? null })
                }
              >
                {t("nextPage")}
              </ListButton>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
