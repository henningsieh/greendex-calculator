import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export const claimContextClass =
  "hidden w-72 shrink-0 flex-col border-r border-border bg-card xl:flex";
export const claimMainClass =
  "@container/content mx-auto w-full max-w-5xl space-y-6 p-4 @lg:px-8 @lg:py-6";
export const claimPanelClass = "space-y-4";

function Bar({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("block rounded-sm bg-muted", className)}
    />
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

export function ClaimReviewsMainSkeleton({ children }: { children?: ReactNode }) {
  return (
    <div
      aria-hidden={children ? undefined : "true"}
      data-testid="claim-reviews-main-skeleton"
      className={claimMainClass}
    >
      <Bar className="h-8 w-2/3" />
      <div className="grid gap-3 sm:grid-cols-3">
        <Bar className="h-16" />
        <Bar className="h-16" />
        <Bar className="h-16" />
      </div>
      <Bar className="h-36" />
      <Bar className="h-28" />
      {children}
    </div>
  );
}

export function ClaimPanelSkeleton() {
  return (
    <div
      aria-hidden="true"
      data-testid="claim-panel-skeleton"
      className="space-y-4"
    >
      <Bar className="h-5 w-40" />
      <Bar className="h-9 w-full" />
      <Bar className="h-9 w-full" />
      <Bar className="h-24 w-full" />
    </div>
  );
}
