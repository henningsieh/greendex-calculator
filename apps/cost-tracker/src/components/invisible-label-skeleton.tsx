import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Invisible-label skeleton overlay. The real translated copy renders
 * invisible so the box is exactly as wide as the resolved content in every
 * locale, with a skeleton bar painted over it (`absolute inset-0`).
 *
 * Callers own their row layout through `className` (tabs use
 * `inline-flex items-center gap-2`, header actions `inline-flex
 * items-center gap-1.5`, bare text needs none) — the module owns the
 * relative frame, the invisibility and the overlay, so the rhythm cannot
 * drift per page.
 */
export function InvisibleLabelSkeleton({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span className={cn("relative", className)}>
      <span className={cn("invisible", className)}>{children}</span>
      <span
        className="absolute inset-0 rounded-sm bg-muted motion-safe:animate-pulse"
        data-testid="loading-skeleton"
      />
    </span>
  );
}
