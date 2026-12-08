import type { ProjectStatus } from "@/features/projects/types";

/**
 * Badge variant names are listed here rather than derived from the shadcn
 * Badge type, because the SPA tree must not reach /components.
 */
type ProjectStatusBadgeVariant =
  | "status-attention"
  | "status-success"
  | "secondary";

/**
 * Single source of truth for Project-status color.
 *
 * Keyed by the Project lifecycle status (PROJECT_STATUSES in types.ts,
 * derived by projectStatus() in project-lifecycle.ts):
 * adding a status breaks this Record at compile time until a presentation is
 * chosen here. Every status visual reads this map, so pill, donut, and meter
 * can never drift apart. Only semantic theme tokens are used, so every theme
 * stays readable. Display order is PROJECT_STATUSES itself; do not keep a
 * second ordering here.
 */
export const STATUS_PRESENTATION: Record<
  ProjectStatus,
  {
    badge: ProjectStatusBadgeVariant;
    chartStroke: string;
    chartDot: string;
    fill: string;
  }
> = {
  open: {
    badge: "status-attention",
    chartStroke: "stroke-brand",
    chartDot: "bg-brand",
    fill: "bg-brand",
  },
  ready: {
    badge: "status-success",
    chartStroke: "stroke-success",
    chartDot: "bg-success",
    fill: "bg-success",
  },
  archived: {
    badge: "secondary",
    chartStroke: "stroke-muted",
    chartDot: "bg-muted",
    fill: "bg-muted",
  },
};
