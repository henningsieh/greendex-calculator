import { DataViewSkeleton } from "@/features/dashboard/components/data-view-skeleton";

const MAIN_CLASS = "mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-8";

/**
 * Same boxes as Dashboard: the header keeps its minimum height and gap, the
 * figures bring their own skeleton built from the resolved wrappers.
 */
export function DashboardSkeleton() {
  return (
    <main
      aria-hidden="true"
      data-testid="dashboard-skeleton"
      className={MAIN_CLASS}
    >
      <header className="flex min-h-24 flex-col gap-2">
        <span className="h-4 w-24 rounded-sm bg-muted motion-safe:animate-pulse" />
        <span className="h-10 w-64 rounded-md bg-muted motion-safe:animate-pulse" />
        <span className="h-6 w-full max-w-4xl rounded-sm bg-muted motion-safe:animate-pulse" />
      </header>
      <DataViewSkeleton />
    </main>
  );
}
