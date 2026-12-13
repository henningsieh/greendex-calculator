export function ProjectResultsSkeleton() {
  return (
    <div aria-hidden className="space-y-3 motion-safe:animate-pulse">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="h-16 rounded-lg bg-muted" />
      ))}
    </div>
  );
}
export function ProjectsIndexSkeleton() {
  return (
    <div aria-hidden className="space-y-5 p-5">
      <div className="h-7 w-32 rounded-sm bg-muted" />
      <div className="h-32 rounded-xl bg-card" />
      <ProjectResultsSkeleton />
    </div>
  );
}
