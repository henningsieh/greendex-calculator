export const projectTabListClass = "mb-4 min-h-10";

export function ProjectPanelSkeleton() {
  return (
    <div
      data-testid="project-panel-skeleton"
      aria-hidden
      className={`${projectTabListClass} mx-auto flex max-w-3xl items-center gap-6 border-b border-border px-2 motion-safe:animate-pulse`}
    >
      <div className="h-3 w-24 rounded-sm bg-muted" />
      <div className="h-3 w-20 rounded-sm bg-muted" />
    </div>
  );
}
