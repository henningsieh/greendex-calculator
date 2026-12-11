"use client";

import { useTranslations } from "@greendex/i18n/client";

import { STATUS_PRESENTATION } from "@/features/projects/status-presentation";
import type { ProjectStatus } from "@/features/projects/types";
import { PROJECT_STATUSES } from "@/features/projects/types";

function slicePercent(count: number, total: number) {
  return total === 0 ? 0 : (count / total) * 100;
}

export function StatusDonut({
  open,
  ready,
  archived,
}: {
  open: number;
  ready: number;
  archived: number;
}) {
  // The slice labels are the Project list's own vocabulary, so the legend and
  // the list can never drift apart.
  const t = useTranslations("projects");
  const counts: Record<ProjectStatus, number> = { open, ready, archived };
  const total = open + ready + archived;
  const slices = PROJECT_STATUSES.map(function (key, index) {
    const before = PROJECT_STATUSES.slice(0, index).reduce(function (
      sum,
      previous,
    ) {
      return sum + slicePercent(counts[previous], total);
    }, 0);
    return {
      key,
      count: counts[key],
      percent: slicePercent(counts[key], total),
      offset: 25 - before,
      ...STATUS_PRESENTATION[key],
    };
  });
  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
      <p className="text-sm font-semibold text-card-foreground">
        {t("dashboard.donutTitle")}
      </p>
      <div className="mt-3 flex flex-col gap-4 xs:flex-row xs:items-center xs:gap-5">
        <svg
          viewBox="0 0 42 42"
          data-testid="spa-status-donut"
          className="size-28 shrink-0 xs:size-32"
        >
          <title>{t("dashboard.donutSummary", { open, ready, archived })}</title>
          <circle
            cx="21"
            cy="21"
            r="15.9155"
            fill="none"
            strokeWidth="7"
            className="stroke-border"
          />
          {slices.map(function (slice) {
            if (slice.percent <= 0) return null;
            return (
              <circle
                key={slice.key}
                cx="21"
                cy="21"
                r="15.9155"
                fill="none"
                strokeWidth="7"
                pathLength={100}
                strokeDasharray={slice.percent + " " + (100 - slice.percent)}
                strokeDashoffset={slice.offset}
                className={slice.chartStroke}
                data-testid={"spa-donut-slice-" + slice.key}
              />
            );
          })}
          <text
            x="21"
            y="21"
            textAnchor="middle"
            dominantBaseline="central"
            className="fill-card-foreground text-[9px] font-bold"
          >
            {total}
          </text>
        </svg>
        <ul className="flex min-w-0 flex-1 flex-col gap-2">
          {slices.map(function (slice) {
            return (
              <li key={slice.key} className="flex items-center gap-2 text-sm">
                <span
                  aria-hidden="true"
                  className={"size-3 shrink-0 rounded-full" + slice.chartDot}
                />
                <span className="truncate text-muted-foreground">
                  {t(`list.status.${slice.key}`)}
                </span>
                <span className="ml-auto font-semibold text-card-foreground tabular-nums">
                  {slice.count}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
