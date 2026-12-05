import { useTranslations } from "@greendex/i18n/client";
import { CalendarDaysIcon, MapPinIcon } from "lucide-react";
import type { ReactNode } from "react";

import { BadgeSkeleton } from "@/components/badge-skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldLineSkeleton } from "@/features/participations/components/field-line-skeleton";

export function ParticipationProjectHeader({
  name,
  period,
  location,
  organizations,
  status,
  metrics,
}: {
  name: string | null;
  period?: ReactNode;
  location?: ReactNode;
  organizations: {
    label: string;
    names: string[] | null;
    kind: "host" | "partner";
    empty?: string;
  }[];
  status?: ReactNode;
  metrics: { label: string; value: number | null }[];
}) {
  const t = useTranslations("projects");
  return (
    <Card
      data-testid="participation-project-header"
      aria-hidden={name === null || undefined}
    >
      <CardHeader>
        <CardTitle
          as="h2"
          data-project-name={name ?? undefined}
          className="wrap-anywhere"
        >
          {name ?? <FieldLineSkeleton className="w-56" />}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <dl
          data-testid="project-context-facts"
          className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          {period && (
            <div className="relative min-w-0 pl-6">
              <dt className="text-xs text-muted-foreground">
                <CalendarDaysIcon
                  aria-hidden="true"
                  className="absolute top-0 left-0 size-4 text-muted-foreground"
                />
                {t("workspace.schedule")}
              </dt>
              <dd className="mt-1 text-sm font-medium tabular-nums">{period}</dd>
            </div>
          )}
          {location && (
            <div className="relative min-w-0 pl-6">
              <dt className="text-xs text-muted-foreground">
                <MapPinIcon
                  aria-hidden="true"
                  className="absolute top-0 left-0 size-4 text-muted-foreground"
                />
                {t("workspace.location")}
              </dt>
              <dd className="mt-1 flex items-center gap-2 text-sm font-medium">
                {location}
              </dd>
            </div>
          )}
          {organizations.map(({ label, names, kind, empty }) => (
            <div key={kind} className="min-w-0">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="mt-1 text-sm font-medium wrap-anywhere">
                {names === null ? (
                  <FieldLineSkeleton className="w-36" />
                ) : names.length ? (
                  names.map((name, index) => (
                    <div
                      key={`${name}-${index}`}
                      data-host-name={kind === "host" ? name : undefined}
                      data-partner-name={kind === "partner" ? name : undefined}
                    >
                      {name}
                    </div>
                  ))
                ) : (
                  empty
                )}
              </dd>
            </div>
          ))}
          {status !== undefined && (
            <div className="min-w-0">
              <dt className="text-xs text-muted-foreground">
                {t("list.statusFilter")}
              </dt>
              <dd className="mt-1">
                {status ?? (
                  <BadgeSkeleton
                    variant="outline"
                    label={t("workspace.active")}
                  />
                )}
              </dd>
            </div>
          )}
        </dl>
      </CardContent>
      {metrics.length > 0 && (
        <CardContent>
          <div className="flex flex-wrap items-end justify-between gap-4 border-t pt-5">
            <dl
              data-testid="project-metrics"
              className="flex flex-wrap gap-x-8 gap-y-3"
            >
              {metrics.map(({ label, value }) => (
                <div key={label}>
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd
                    className="text-sm font-medium tabular-nums"
                    data-metric-value={value ?? undefined}
                  >
                    {value ?? <FieldLineSkeleton className="w-[2ch]" />}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </CardContent>
      )}
    </Card>
  );
}
