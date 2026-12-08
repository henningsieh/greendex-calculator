"use client";

import { useTranslations } from "@greendex/i18n/client";

import { cn } from "@/lib/utils";

/** The three list statuses; structurally identical to the Project feature's type. */
export type StatusPillStatus = "open" | "ready" | "archived";

const STYLES: Record<StatusPillStatus, string> = {
  open: "border-primary/35 bg-primary/10 text-primary",
  ready: "border-success/35 bg-success/10 text-success",
  archived: "border-border bg-muted text-muted-foreground",
};

/**
 * Status of a Project in a list or card. Owned by the app, built on theme
 * tokens only, so every theme stays readable and no shadcn Badge is involved.
 */
export function ProjectStatusPill({
  status,
  compact = false,
}: {
  status: StatusPillStatus;
  compact?: boolean;
}) {
  const t = useTranslations("projects");

  return (
    <span
      data-status={status}
      data-testid="project-status"
      className={cn(
        "inline-flex items-center gap-1 rounded-full border font-medium whitespace-nowrap",
        compact ? "px-1.5 py-0.5 text-[0.6875rem]" : "px-2.5 py-0.5 text-xs",
        STYLES[status],
      )}
    >
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {t(`list.status.${status}`)}
    </span>
  );
}
