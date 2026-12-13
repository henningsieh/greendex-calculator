"use client";

import { useClaimStatusPresentation } from "@/features/claims/components/use-claim-status-presentation";
import type { ClaimStatus } from "@/features/claims/types";

export function ClaimStatusRow({
  status: claimStatus,
}: {
  status: ClaimStatus | null;
}) {
  const { status, label, dotClass } = useClaimStatusPresentation(
    claimStatus,
    "row",
  );

  return (
    <span
      data-testid="claim-status"
      data-status={status}
      className="flex items-center gap-1.5 text-xs text-foreground"
    >
      <span aria-hidden="true" className={`size-1.5 rounded-full ${dotClass}`} />
      {label}
    </span>
  );
}
