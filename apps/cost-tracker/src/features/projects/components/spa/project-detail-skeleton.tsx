export function ProjectDetailSkeleton() {
  return (
    <article
      data-testid="project-detail-skeleton"
      aria-hidden
      className="mx-auto max-w-5xl space-y-6 p-6 motion-safe:animate-pulse"
    >
      <div className="h-8 w-1/4 rounded-lg bg-muted" />
      <div className="h-9 w-3/4 rounded-lg bg-muted" />
      <div className="h-4 w-1/3 rounded-lg bg-muted" />
      <div className="h-20 border-y border-border" />
      <div className="h-16 rounded-lg bg-muted" />
      <div className="h-48 rounded-xl border border-border bg-card" />
    </article>
  );
}
