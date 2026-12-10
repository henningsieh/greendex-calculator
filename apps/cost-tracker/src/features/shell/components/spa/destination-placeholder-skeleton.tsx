import { BOX_CLASS } from "@/features/shell/components/spa/destination-placeholder";

/** Same box and line heights as DestinationPlaceholder. */
export function DestinationPlaceholderSkeleton() {
  return (
    <div aria-hidden="true" className={BOX_CLASS}>
      <div className="flex max-w-sm flex-col items-center gap-3">
        <span className="h-5 w-32 rounded-sm bg-muted motion-safe:animate-pulse" />
        <span className="h-4 w-56 rounded-sm bg-muted motion-safe:animate-pulse" />
      </div>
    </div>
  );
}
