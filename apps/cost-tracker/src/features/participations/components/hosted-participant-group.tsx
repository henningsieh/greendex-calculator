"use client";

import { useTranslations } from "@greendex/i18n/client";
import type { ReactNode } from "react";

import { CountryValue } from "@/components/country-value";
import { InvisibleLabelSkeleton } from "@/components/invisible-label-skeleton";
import { Badge } from "@/components/ui/badge";
import { FieldLineSkeleton } from "@/features/participations/components/field-line-skeleton";
import type { Outputs } from "@/lib/orpc/router";

type Group =
  Outputs["participations"]["listHostedReport"]["organizations"][number];

export function HostedParticipantGroup({
  group,
  headingId,
  testId,
  children,
}: {
  group?: Pick<
    Group,
    "name" | "country" | "participantCount" | "completedCount" | "pendingCount"
  >;
  headingId?: string;
  testId: string;
  children: ReactNode;
}) {
  const t = useTranslations("participations");
  const participantCountLabel = t("report.participantCount", {
    count: group?.participantCount ?? 0,
  });
  const completedLabel = `${group?.completedCount ?? 0} ${t("report.completed")}`;
  const pendingLabel = `${group?.pendingCount ?? 0} ${t("report.pending")}`;
  return (
    <section
      data-testid={testId}
      aria-labelledby={headingId}
      aria-hidden={group ? undefined : true}
      className="flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="max-w-full min-w-0">
          <h2 id={headingId} className="text-lg font-semibold wrap-anywhere">
            {group?.name ?? <FieldLineSkeleton className="w-48" />}
          </h2>
          <div className="grid justify-items-start text-sm text-muted-foreground">
            {group ? (
              <CountryValue code={group.country} fallback={t("report.notSet")} />
            ) : (
              <FieldLineSkeleton className="w-32" />
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge data-participant-count={group?.participantCount}>
            {group ? (
              participantCountLabel
            ) : (
              <InvisibleLabelSkeleton>
                {participantCountLabel}
              </InvisibleLabelSkeleton>
            )}
          </Badge>
          <Badge variant="secondary" data-completed-count={group?.completedCount}>
            {group ? (
              completedLabel
            ) : (
              <InvisibleLabelSkeleton>{completedLabel}</InvisibleLabelSkeleton>
            )}
          </Badge>
          <Badge variant="secondary" data-pending-count={group?.pendingCount}>
            {group ? (
              pendingLabel
            ) : (
              <InvisibleLabelSkeleton>{pendingLabel}</InvisibleLabelSkeleton>
            )}
          </Badge>
        </div>
      </div>
      {children}
    </section>
  );
}
