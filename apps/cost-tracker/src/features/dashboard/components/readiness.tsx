"use client";

import { useTranslations } from "@greendex/i18n/client";
import {
  Meter,
  MeterIndicator,
  MeterLabel,
  MeterTrack,
  MeterValue,
} from "@ui-sdk/react/meter";

import { STATUS_PRESENTATION } from "@/features/projects/status-presentation";

export function Readiness({ ready, loaded }: { ready: number; loaded: number }) {
  const t = useTranslations("projects.dashboard");
  const percent = loaded === 0 ? 0 : Math.round((ready / loaded) * 100);
  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
      <Meter value={percent} data-testid="spa-readiness-meter">
        <MeterLabel>{t("readiness")}</MeterLabel>
        <MeterValue />
        <MeterTrack>
          <MeterIndicator className={STATUS_PRESENTATION.ready.fill} />
        </MeterTrack>
      </Meter>
      <p className="mt-2 text-sm text-muted-foreground">
        {t("readySummary", { ready, loaded })}
      </p>
    </div>
  );
}
