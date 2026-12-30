import type { ReactNode } from "react";

import { Bar, claimMainClass } from "./claim-reviews-skeleton";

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
