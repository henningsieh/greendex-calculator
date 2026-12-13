import { HostPeopleSkeleton } from "@/features/participations/components/spa/host-people-skeleton";

export function ProjectPanelSkeleton() {
  return (
    <div data-testid="project-panel-skeleton" aria-hidden className="space-y-4">
      <div className="h-6 w-3/4 rounded-lg bg-muted" />
      <div className="h-9 border-b border-border" />
      <HostPeopleSkeleton />
    </div>
  );
}
