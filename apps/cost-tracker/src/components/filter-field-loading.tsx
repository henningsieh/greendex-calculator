import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * One labelled filter control skeleton: `text-sm` label bar, `gap-2`,
 * `h-10` control. Shared by the Project list and Claim review queue
 * filters so their card geometry cannot drift per page.
 */
export function FilterFieldSkeleton({ wide = false }: { wide?: boolean }) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-2",
        wide && "@4xl/content:col-span-2",
      )}
    >
      <Skeleton className="h-5 w-20" data-testid="loading-skeleton" />
      <Skeleton className="h-10 w-full" data-testid="loading-skeleton" />
    </div>
  );
}
