import type { ReactNode } from "react";

import { RegisterCard } from "@/components/register-card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * Shared register-card skeleton on the real `RegisterCard` frame, so the
 * header row (`gap-2`), the detail grid (`minmax(5.5rem,0.7fr)`, `pt-2`)
 * and the footer (`pt-1.5`) match the resolved Projects and Claims cards.
 * Status badge and footer link differ per register (`compact` project
 * badges vs `claim-state` badges, `h-6` vs `h-8` links), so callers pass
 * those nodes — everything else stays sketched identically.
 */
export function RegisterCardSkeleton({
  rows = 3,
  valueClassName = "max-w-36",
  status,
  footer,
}: {
  /** Detail rows; Projects show four, the Claim queue three. */
  rows?: number;
  /** Cap for the right-aligned detail values; Claims use `max-w-28`. */
  valueClassName?: string;
  /** Status badge node, e.g. a `BadgeSkeleton` in the register's variant. */
  status: ReactNode;
  /** Trailing action node, e.g. an `h-6`/`h-8` bar matching the link density. */
  footer?: ReactNode;
}) {
  return (
    <RegisterCard
      title={<Skeleton className="h-5 w-2/3" data-testid="loading-skeleton" />}
      status={status}
      details={Array.from({ length: rows }, (_, index) => ({
        id: `skeleton-row-${index}`,
        label: <Skeleton className="h-4 w-16" data-testid="loading-skeleton" />,
        value: (
          <Skeleton
            className={cn("ml-auto h-4 w-full", valueClassName)}
            data-testid="loading-skeleton"
          />
        ),
      }))}
      footer={footer}
    />
  );
}
