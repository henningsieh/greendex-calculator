"use client";

import { useClaimStatusPresentation } from "@/features/claims/components/use-claim-status-presentation";
import type { ClaimStatus } from "@/features/claims/types";
import { cn } from "@/lib/utils";

export function ClaimStatusBadge({ status }: { status: ClaimStatus | null }) {
  const {
    status: resolved,
    label,
    dotClass,
  } = useClaimStatusPresentation(status, "badge");
  return (
    <span
      data-testid="claim-status-badge"
      data-status={resolved}
      data-claim-status={resolved}
      className="inline-flex w-fit items-center gap-1.5 rounded-full border border-border bg-muted px-2 py-0.5 text-xs font-medium text-foreground"
    >
      <span
        aria-hidden="true"
        className={cn("size-1.5 rounded-full", dotClass)}
      />
      {label}
    </span>
  );
}
