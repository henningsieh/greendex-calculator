"use client";

import { FilterFieldSkeleton } from "@/components/filter-field-loading";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Loading twin of `ClaimQueueFilters`: the search box spanning two columns,
 * the mobile disclosure and the three selects in the same grid.
 */
export function ClaimReviewQueueFiltersLoading() {
  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-4">
      <div className="grid min-w-0 gap-3 md:grid-cols-2 @4xl/content:grid-cols-5">
        <FilterFieldSkeleton wide />
        <div className="max-md:block md:contents">
          <div className="max-md:flex md:hidden">
            <Skeleton className="h-9.5 w-full" data-testid="loading-skeleton" />
          </div>
          <div
            className="max-md:mt-3 max-md:hidden md:contents"
            data-open={false}
          >
            <FilterFieldSkeleton />
            <FilterFieldSkeleton />
            <FilterFieldSkeleton />
          </div>
        </div>
      </div>
    </div>
  );
}
