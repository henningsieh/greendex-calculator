import { RegisterCard } from "@/components/register-card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * Shared register-card skeleton, rendered on the real `RegisterCard` frame
 * so title row (`gap-2`), detail grid (`minmax(5.5rem,0.7fr)`, `pt-2`) and
 * footer (`pt-1.5`) match the resolved Projects and Claims cards exactly.
 * Only what is unknowable during loading stays sketched: title length,
 * badge text and row values.
 */
export function RegisterCardSkeleton({
  rows = 3,
  footer = true,
  valueClassName = "max-w-36",
}: {
  /** Detail rows; Projects show four, the Claim queue three. */
  rows?: number;
  /** Trailing action row, like the resolved card footer. */
  footer?: boolean;
  /** Cap for the right-aligned value bars; Claims use `max-w-28`. */
  valueClassName?: string;
}) {
  return (
    <RegisterCard
      title={<Skeleton className="h-5 w-2/3" data-testid="loading-skeleton" />}
      status={
        <Skeleton className="h-6 w-20 shrink-0" data-testid="loading-skeleton" />
      }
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
      footer={
        footer ? (
          <Skeleton className="ml-auto h-4 w-24" data-testid="loading-skeleton" />
        ) : undefined
      }
    />
  );
}
