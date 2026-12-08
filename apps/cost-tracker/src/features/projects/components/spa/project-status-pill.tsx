"use client";

import { useTranslations } from "@greendex/i18n/client";

import type { ProjectStatus } from "@/features/projects/types";
import { StatusPill, type StatusTone } from "@/ui-sdk/status-pill";

const TONES: Record<ProjectStatus, StatusTone> = {
  open: "attention",
  ready: "success",
  archived: "muted",
};

/** Project status: the feature owns the vocabulary, the pill owns the shape. */
export function ProjectStatusPill({
  status,
  compact = false,
}: {
  status: ProjectStatus;
  compact?: boolean;
}) {
  const t = useTranslations("projects");

  return (
    <StatusPill
      tone={TONES[status]}
      compact={compact}
      data-status={status}
      data-testid="project-status"
    >
      {t(`list.status.${status}`)}
    </StatusPill>
  );
}
