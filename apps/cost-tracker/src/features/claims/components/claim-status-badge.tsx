"use client";

import { InvisibleLabelSkeleton } from "@/components/invisible-label-skeleton";
import { Badge } from "@/components/ui/badge";
import { useClaimStatusPresentation } from "@/features/claims/components/use-claim-status-presentation";
import type { ClaimStatus } from "@/features/claims/types";
import { cn } from "@/lib/utils";

export function ClaimStatusBadge({
  loading = false,
  status: claimStatus,
}: {
  loading?: boolean;
  status: ClaimStatus | null;
}) {
  const { status, label, dotClass } = useClaimStatusPresentation(
    claimStatus,
    "badge",
  );

  return (
    <Badge
      aria-hidden={loading || undefined}
      data-testid={loading ? undefined : "claim-status"}
      data-status={loading ? undefined : status}
      data-claim-status={loading ? undefined : status}
      variant="claim-state"
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-2 shrink-0 rounded-full",
          loading ? "bg-muted" : dotClass,
        )}
      />
      {loading ? <InvisibleLabelSkeleton>{label}</InvisibleLabelSkeleton> : label}
    </Badge>
  );
}
