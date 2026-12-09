"use client";

import { useTranslations } from "@greendex/i18n/client";

import type { ClaimStatus } from "@/features/claims/types";

const DOT: Record<ClaimStatus, string> = {
  approved: "bg-success",
  correction_requested: "bg-destructive",
  in_preparation: "bg-muted-foreground",
  paid: "bg-success",
  rejected: "bg-destructive",
  submitted: "bg-primary",
};

/**
 * Claim status as text and dot.
 *
 * Client-side on purpose: the label comes from the claims bundle, the caller is
 * a server-rendered panel, and a synchronous component needs no skeleton of its
 * own inside that panel.
 */
export function ClaimStatusRow({ status }: { status: ClaimStatus }) {
  const t = useTranslations("claims.workspace.status");

  return (
    <span
      data-testid="claim-status"
      data-status={status}
      className="flex items-center gap-1.5 text-xs text-foreground"
    >
      <span
        aria-hidden="true"
        className={`size-1.5 rounded-full ${DOT[status]}`}
      />
      {t(status)}
    </span>
  );
}
