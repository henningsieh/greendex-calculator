"use client";

/* eslint-disable shadcn/no-restyle -- This dense review register owns sentence-case sorting controls and compact data-cell typography. */

import { useFormatter, useTranslations } from "@greendex/i18n/client";
import { useDateFormat } from "@greendex/i18n/datetime/client";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  ArrowDownIcon,
  ArrowUpDownIcon,
  ArrowUpIcon,
  ClipboardCheckIcon,
} from "lucide-react";
import { useQueryStates } from "nuqs";
import { useState, useSyncExternalStore } from "react";

import { projectPath } from "@/app/paths";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ClaimReviewLink } from "@/features/claims/components/claim-review-link";
import { ClaimReviewQueueCard } from "@/features/claims/components/claim-review-queue-card";
import {
  ClaimReviewQueuePaginationFrame,
  ClaimReviewQueueRefreshFrame,
} from "@/features/claims/components/claim-review-queue-control-frames";
import {
  CLAIM_QUEUE_FILTER_IDS,
  ClaimReviewQueueFiltersFrame,
} from "@/features/claims/components/claim-review-queue-filters-frame";
import { ClaimReviewQueueHeading } from "@/features/claims/components/claim-review-queue-heading";
import { ClaimReviewQueueLoading } from "@/features/claims/components/claim-review-queue-loading";
import { ClaimStatusBadge } from "@/features/claims/components/claim-status-badge";
import {
  claimQueueParsers,
  getClaimQueueQueryOptions,
  normalizeClaimQueueState,
} from "@/features/claims/queue-query-options";
import type {
  ClaimQueueQueryState,
  ClaimQueueState,
  ClaimQueuePageSize,
  ClaimQueueSort,
} from "@/features/claims/types";
import {
  CLAIM_QUEUE_PAGE_SIZES,
  CLAIM_QUEUE_SORTS,
} from "@/features/claims/validation-schemas";
import { useDebouncedSearchDraft } from "@/hooks/use-debounced-search-draft";
import { Link } from "@/lib/i18n/routing";
import { cn } from "@/lib/utils";
import { viewTransitionType } from "@/lib/view-transitions";

type SortField = "submitted" | "project" | "partner";

const sortKeys: Record<ClaimQueueSort, string> = {
  "submitted-asc": "submittedAsc",
  "submitted-desc": "submittedDesc",
  "project-asc": "projectAsc",
  "project-desc": "projectDesc",
  "partner-asc": "partnerAsc",
  "partner-desc": "partnerDesc",
};

function sortField(sort: ClaimQueueSort): SortField {
  return sort.startsWith("submitted")
    ? "submitted"
    : sort.startsWith("project")
      ? "project"
      : "partner";
}

function sortDirection(sort: ClaimQueueSort) {
  return sort.endsWith("-desc") ? "desc" : "asc";
}

function nextSort(current: ClaimQueueSort, field: SortField): ClaimQueueSort {
  if (sortField(current) !== field) return `${field}-asc`;
  return `${field}-${sortDirection(current) === "asc" ? "desc" : "asc"}`;
}

function SortHeader({
  field,
  label,
  currentSort,
  disabled,
  onSort,
  testId,
}: {
  field: SortField;
  label: string;
  currentSort: ClaimQueueSort;
  disabled: boolean;
  onSort: (sort: ClaimQueueSort) => void;
  testId: string;
}) {
  const t = useTranslations("claims.queue");
  const active = sortField(currentSort) === field;
  const direction = active ? sortDirection(currentSort) : null;
  const Icon =
    direction === "asc"
      ? ArrowUpIcon
      : direction === "desc"
        ? ArrowDownIcon
        : ArrowUpDownIcon;
  return (
    <Button
      className="-ml-2 h-auto min-h-9 justify-start gap-1 px-2 text-xs font-medium tracking-normal whitespace-nowrap normal-case"
      aria-label={
        direction
          ? t("sortHeaderActive", {
              direction: t(`sortDirection.${direction}`),
              field: label,
            })
          : t("sortHeaderInactive", { field: label })
      }
      data-testid={testId}
      disabled={disabled}
      onClick={() => onSort(nextSort(currentSort, field))}
      size="xs"
      type="button"
      variant="ghost"
    >
      <span className="whitespace-nowrap">{label}</span>
      <Icon aria-hidden="true" data-icon="inline-end" />
    </Button>
  );
}

function ClaimQueueFilters({
  onSearchChange,
  partnerOptions,
  searchDraft,
  state,
  setUrlState,
}: {
  onSearchChange: (search: string) => void;
  partnerOptions: { id: string; name: string }[];
  searchDraft: string;
  state: ClaimQueueState;
  setUrlState: ClaimQueueQueryState[1];
}) {
  const t = useTranslations("claims.queue");
  const [filtersOpen, setFiltersOpen] = useState(false);

  const hiddenFilterCount = Number(Boolean(state.partnerOrganizationId));

  const pageSizeItems = CLAIM_QUEUE_PAGE_SIZES.map((value) => ({
    value: String(value),
    label: String(value),
  }));

  return (
    <ClaimReviewQueueFiltersFrame
      controls={{
        search: { value: searchDraft, onChange: onSearchChange },
        disclosure: {
          open: filtersOpen,
          count: hiddenFilterCount,
          onToggle: () => setFiltersOpen((open) => !open),
        },
        partner: (
          <Select
            items={[
              { value: "all", label: t("allPartners") },
              ...partnerOptions.map((partner) => ({
                value: partner.id,
                label: partner.name,
              })),
            ]}
            onValueChange={(value) =>
              void setUrlState({
                cursor: null,
                partnerOrganizationId: value === "all" ? null : value,
              })
            }
            value={state.partnerOrganizationId ?? "all"}
          >
            <SelectTrigger
              className="w-full"
              id={CLAIM_QUEUE_FILTER_IDS.partner}
              data-testid="claim-partner-filter"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="all">{t("allPartners")}</SelectItem>
                {partnerOptions.map((partner) => (
                  <SelectItem key={partner.id} value={partner.id}>
                    {partner.name}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        ),
        sort: (
          <Select
            items={CLAIM_QUEUE_SORTS.map((value) => ({
              value,
              label: t(`sort.${sortKeys[value]}`),
            }))}
            onValueChange={(value) => {
              const sort = CLAIM_QUEUE_SORTS.find((item) => item === value);
              if (sort) void setUrlState({ cursor: null, sort });
            }}
            value={state.sort}
          >
            <SelectTrigger
              className="w-full"
              id={CLAIM_QUEUE_FILTER_IDS.sort}
              data-testid="claim-sort"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {CLAIM_QUEUE_SORTS.map((value) => (
                  <SelectItem key={value} value={value}>
                    {t(`sort.${sortKeys[value]}`)}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        ),
        pageSize: (
          <Select
            items={pageSizeItems}
            onValueChange={(value) => {
              const pageSize = Number(value);
              if (CLAIM_QUEUE_PAGE_SIZES.includes(pageSize as ClaimQueuePageSize))
                void setUrlState({
                  cursor: null,
                  pageSize: pageSize as ClaimQueuePageSize,
                });
            }}
            value={String(state.pageSize)}
          >
            <SelectTrigger
              className="w-full"
              id={CLAIM_QUEUE_FILTER_IDS.pageSize}
              data-testid="claim-page-size"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {CLAIM_QUEUE_PAGE_SIZES.map((value) => (
                  <SelectItem key={value} value={String(value)}>
                    {value}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        ),
      }}
    />
  );
}

export function ClaimReviewQueue() {
  const t = useTranslations("claims.queue");
  const format = useFormatter();
  const dateFormat = useDateFormat();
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
  const isHydrated = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );
  const { data, dataUpdatedAt, isFetching, isPlaceholderData, refetch } =
    useQuery({
      ...getClaimQueueQueryOptions(state),
      placeholderData: keepPreviousData,
      refetchOnMount: "always",
      staleTime: 0,
    });
  if (!data) return <ClaimReviewQueueLoading />;
  const filtered = data.metrics.filtered;
  const whole = data.metrics.whole;
  const hasRows = data.rows.length > 0;
  const metrics = [
    {
      key: "claims",
      label:
        filtered.claimCount !== whole.claimCount
          ? t("metrics.claimsTotal", { count: format.number(whole.claimCount) })
          : t("metrics.claims"),
      value: filtered.claimCount,
    },
    {
      key: "projects",
      label: t("metrics.projects"),
      value: filtered.projectCount,
    },
    {
      key: "partners",
      label: t("metrics.partners"),
      value: filtered.partnerOrganizationCount,
    },
  ];
  const hasActiveFilters = Boolean(state.search || state.partnerOrganizationId);
  const hasNoMatches =
    hasActiveFilters && filtered.claimCount === 0 && whole.claimCount > 0;
  const emptyTitleKey = hasNoMatches ? "noMatchesTitle" : "emptyTitle";

  const onSort = (sort: ClaimQueueSort) =>
    void setUrlState({ cursor: null, sort });

  const emptyState = (
    <Empty
      className="min-h-56 rounded-xl"
      data-testid="review-queue-empty"
      variant="outlined"
    >
      <EmptyMedia variant="icon">
        <ClipboardCheckIcon aria-hidden="true" className="size-7" />
      </EmptyMedia>
      <EmptyHeader>
        <EmptyTitle data-message={emptyTitleKey}>
          {hasNoMatches ? t("noMatchesTitle") : t("emptyTitle")}
        </EmptyTitle>
        <EmptyDescription>
          {hasNoMatches ? t("noMatchesDescription") : t("emptyDescription")}
        </EmptyDescription>
      </EmptyHeader>
      {hasActiveFilters && (
        <Button
          data-testid="claim-queue-clear-filters"
          onClick={() => {
            // The URL search may already be empty; cancel the pending draft
            // here so Clear filters cannot be undone by the debounce.
            resetDraft("");
            void setUrlState({
              cursor: null,
              partnerOrganizationId: null,
              search: null,
            });
          }}
          size="xs"
          type="button"
          variant="outline"
        >
          {t("clearFilters")}
        </Button>
      )}
    </Empty>
  );

  return (
    <section
      aria-label={t("label")}
      className="flex min-w-0 flex-col gap-4"
      data-hydrated={isHydrated ? "true" : undefined}
      data-testid="review-queue"
    >
      <ClaimReviewQueueHeading />

      <ClaimQueueFilters
        onSearchChange={updateSearch}
        partnerOptions={data.partnerOptions}
        searchDraft={searchDraft}
        setUrlState={setUrlState}
        state={state}
      />

      <ClaimReviewQueueRefreshFrame
        refresh={{
          fetching: isFetching,
          onRefresh: () => void refetch(),
          status: isFetching
            ? t("refreshing")
            : t("updatedAt", {
                time: dateFormat.format(dataUpdatedAt, "time.seconds"),
              }),
        }}
      />

      {(hasRows || !isPlaceholderData) && (
        <div
          className="flex min-w-0 flex-col gap-4"
          data-testid="claim-queue-results"
        >
          {/* The filtered-total label is longer than the unfiltered label.
              Below the content lg breakpoint, the two-row grid keeps the
              result boundary fixed when that label wraps. */}
          <dl
            className="grid w-full min-w-0 grid-cols-2 justify-start gap-x-6 gap-y-1 text-start @lg/content:flex @lg/content:flex-wrap"
            data-testid="claim-queue-metrics"
          >
            {metrics.map(({ key, label, value }, index) => (
              <div
                className={cn(
                  "flex items-baseline gap-2 text-base",
                  index === 0 && "col-span-2",
                )}
                key={key}
              >
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-semibold tabular-nums">
                  {format.number(value)}
                </dd>
              </div>
            ))}
          </dl>
          {hasRows ? (
            <>
              <div className="hidden @4xl/content:block">
                <div className="min-w-0 overflow-hidden rounded-xl border bg-card">
                  <Table aria-label={t("label")} className="table-fixed">
                    <TableHeader className="bg-muted/40">
                      <TableRow>
                        <TableHead className="w-[18%] whitespace-nowrap">
                          <SortHeader
                            currentSort={state.sort}
                            disabled={!isHydrated}
                            field="project"
                            label={t("columns.project")}
                            onSort={onSort}
                            testId="sort-claim-project"
                          />
                        </TableHead>
                        <TableHead className="w-[20%] px-2 whitespace-nowrap">
                          <SortHeader
                            currentSort={state.sort}
                            disabled={!isHydrated}
                            field="partner"
                            label={t("columns.partner")}
                            onSort={onSort}
                            testId="sort-claim-partner"
                          />
                        </TableHead>
                        <TableHead className="w-[17%] px-2 tracking-normal whitespace-nowrap normal-case">
                          {t("columns.status")}
                        </TableHead>
                        <TableHead className="w-[13%] px-2 whitespace-nowrap">
                          <SortHeader
                            currentSort={state.sort}
                            disabled={!isHydrated}
                            field="submitted"
                            label={t("columns.submitted")}
                            onSort={onSort}
                            testId="sort-claim-submitted"
                          />
                        </TableHead>
                        {/* The fixed register gives this column less width than its
                        one-line label needs, so the header wraps instead of
                        overflowing the column. */}
                        <TableHead className="w-[14%] px-2 text-right tracking-normal whitespace-normal normal-case">
                          {t("columns.estimatedReimbursement")}
                        </TableHead>
                        <TableHead
                          className="w-[18%] px-2 text-right tracking-normal whitespace-nowrap normal-case"
                          data-testid="claim-column-header-claimReview"
                        >
                          {/* The link's label is the column's meaning, so the
                          header stays bare on screen; assistive tech still
                          gets the column name. */}
                          <span className="sr-only">
                            {t("columns.claimReview")}
                          </span>
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.rows.map((row) => (
                        <TableRow
                          data-claim-row={row.partnershipId}
                          key={row.partnershipId}
                        >
                          <TableCell className="min-w-0 px-2 text-xs">
                            <Link
                              className="block truncate font-medium link-prose"
                              href={projectPath(row.projectId)}
                              title={row.projectName}
                              transitionTypes={[viewTransitionType.forward]}
                            >
                              {row.projectName}
                            </Link>
                          </TableCell>
                          <TableCell
                            className="min-w-0 truncate px-2 text-xs"
                            title={row.organizationName}
                          >
                            {row.organizationName}
                          </TableCell>
                          <TableCell className="px-2 text-xs">
                            <ClaimStatusBadge status="submitted" />
                          </TableCell>
                          <TableCell className="px-2 text-xs whitespace-nowrap tabular-nums">
                            {dateFormat.format(row.submittedAt, "date.medium")}
                          </TableCell>
                          <TableCell className="px-2 text-right text-xs whitespace-nowrap tabular-nums">
                            {`${row.reimbursementAmountEur} ${t("currencyEur")}`}
                          </TableCell>
                          <TableCell className="px-2 text-right text-xs">
                            <ClaimReviewLink
                              density="compact"
                              partnershipId={row.partnershipId}
                              testId={`review-claim-${row.partnershipId}`}
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 @2xl/content:grid-cols-2 @4xl/content:hidden">
                {data.rows.map((row) => (
                  <ClaimReviewQueueCard key={row.partnershipId} row={row} />
                ))}
              </div>

              <ClaimReviewQueuePaginationFrame
                page={{
                  shown: data.rows.length,
                  total: filtered.claimCount,
                  previous: data.previousCursor
                    ? () => void setUrlState({ cursor: data.previousCursor })
                    : undefined,
                  next: data.nextCursor
                    ? () => void setUrlState({ cursor: data.nextCursor })
                    : undefined,
                }}
              />
            </>
          ) : (
            emptyState
          )}
        </div>
      )}
    </section>
  );
}
