export function OrganizationPickerSkeleton() {
  return (
    <div aria-hidden className="space-y-2 motion-safe:animate-pulse">
      <div className="h-9 rounded-lg bg-muted" />
      <div className="h-10 rounded-lg bg-muted" />
      <div className="h-10 rounded-lg bg-muted" />
    </div>
  );
}
