import { cn } from "@/lib/utils";

export function FieldLineSkeleton({ className }: { className: string }) {
  return (
    <span className="grid h-lh max-w-full items-center" aria-hidden="true">
      <span
        className={cn(
          "h-[0.65em] max-w-full rounded-md bg-muted motion-safe:animate-pulse",
          className,
        )}
        data-slot="skeleton"
        data-testid="loading-skeleton"
      />
    </span>
  );
}
