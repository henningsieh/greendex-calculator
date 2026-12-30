import { cn } from "@/lib/utils";

import { Bar } from "./claim-reviews-skeleton";

export const claimContextClass =
  "flex min-h-0 shrink-0 flex-col border-border bg-card max-md:max-h-[45%] max-md:border-b md:w-56 md:border-e xl:w-72";

export function ClaimReviewsRowsSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-2">
      {Array.from({ length: 5 }, (_, index) => (
        <div key={index} className="space-y-2 rounded-lg p-2">
          <Bar className="h-4 w-4/5" />
          <Bar className="h-3 w-3/5" />
          <Bar className="h-3 w-2/5" />
        </div>
      ))}
    </div>
  );
}

export function ClaimReviewsContextSkeleton({
  record = false,
}: {
  record?: boolean;
}) {
  return (
    <div
      aria-hidden="true"
      data-testid="claim-reviews-context-skeleton"
      className={cn(claimContextClass, record && "max-md:hidden")}
    >
      <div className="shrink-0 space-y-3 p-3">
        <Bar className="h-5 w-32" />
        <Bar className="h-9 w-full rounded-lg" />
        <div className="flex gap-2">
          <Bar className="h-6.5 flex-1" />
          <Bar className="h-6.5 flex-1" />
        </div>
      </div>
      <div className="space-y-2 px-3 pb-3">
        <ClaimReviewsRowsSkeleton />
      </div>
    </div>
  );
}
