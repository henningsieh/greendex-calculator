import { useTranslations } from "@greendex/i18n/client";
import { RefreshCwIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

function PendingRefreshAction({ children }: { children: ReactNode }) {
  return (
    <div aria-hidden="true" className="relative flex w-fit">
      <span
        className={cn(
          buttonVariants({ size: "xs", variant: "outline" }),
          "invisible",
        )}
      >
        {children}
      </span>
      <Skeleton className="absolute inset-0" data-testid="loading-skeleton" />
    </div>
  );
}

export function ClaimReviewQueueRefreshFrame({
  refresh,
}: {
  refresh?: { status: string; fetching: boolean; onRefresh: () => void };
}) {
  const t = useTranslations("claims.queue");
  const label = t("refresh");
  const action = (
    <>
      <RefreshCwIcon
        aria-hidden="true"
        className={refresh?.fetching ? "motion-safe:animate-spin" : undefined}
      />
      <span className="hidden @lg/content:inline">{label}</span>
    </>
  );

  return (
    <div className="grid min-w-0 items-center gap-3 text-xs text-muted-foreground @xs/content:grid-cols-[minmax(0,1fr)_auto]">
      <div className="grid min-w-0">
        <span aria-hidden="true" className="invisible col-start-1 row-start-1">
          {t("refreshing")}
        </span>
        {refresh ? (
          <span
            aria-live="polite"
            className="col-start-1 row-start-1 self-center"
          >
            {refresh.status}
          </span>
        ) : (
          <Skeleton
            aria-hidden="true"
            className="col-start-1 row-start-1 h-lh w-40 max-w-full self-center"
            data-testid="loading-skeleton"
          />
        )}
      </div>
      {refresh ? (
        <Button
          aria-label={label}
          className="justify-self-start"
          data-testid="refresh-claim-queue"
          disabled={refresh.fetching}
          onClick={refresh.onRefresh}
          size="xs"
          type="button"
          variant="outline"
        >
          {action}
        </Button>
      ) : (
        <PendingRefreshAction>{action}</PendingRefreshAction>
      )}
    </div>
  );
}

export function ClaimReviewQueuePaginationFrame({
  page,
}: {
  page: {
    shown: number;
    total: number;
    previous?: () => void;
    next?: () => void;
  };
}) {
  const t = useTranslations("claims.queue");
  const nextLabel = t("nextPage");

  return (
    <div className="grid min-w-0 items-center gap-3 @lg/content:grid-cols-[minmax(0,1fr)_auto]">
      <div className="flex min-h-[2lh] items-center text-xs text-muted-foreground tabular-nums @xs/content:min-h-0">
        <p>{t("showingCount", { shown: page.shown, total: page.total })}</p>
      </div>
      <div className="flex flex-wrap gap-2 @lg/content:justify-end">
        {page.previous && (
          <Button
            data-testid="previous-claim-page"
            onClick={page.previous}
            type="button"
            variant="outline"
          >
            {t("previousPage")}
          </Button>
        )}
        <Button
          data-testid="next-claim-page"
          disabled={!page.next}
          onClick={page.next}
          type="button"
          variant="outline"
        >
          {nextLabel}
        </Button>
      </div>
    </div>
  );
}
