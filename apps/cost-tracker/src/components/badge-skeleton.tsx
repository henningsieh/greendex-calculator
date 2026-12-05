"use client";

import type { ComponentProps, ReactNode } from "react";

import { InvisibleLabelSkeleton } from "@/components/invisible-label-skeleton";
import { Badge } from "@/components/ui/badge";

/**
 * Skeleton for every status and count badge: the real `Badge` frame keeps
 * the exact box (font metrics, padding, border), so the row keeps its
 * resolved height. Only the label text is sketched — pass a short
 * representative label in the page locale.
 */
export function BadgeSkeleton({
  variant,
  className,
  label,
}: {
  variant: ComponentProps<typeof Badge>["variant"];
  className?: string;
  label: ReactNode;
}) {
  return (
    <Badge variant={variant} className={className}>
      <InvisibleLabelSkeleton>{label}</InvisibleLabelSkeleton>
    </Badge>
  );
}
