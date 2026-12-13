import { useTranslations } from "@greendex/i18n/client";

import type { ClaimStatus } from "@/features/claims/types";

const dotClasses = {
  approved: "bg-success",
  correction_requested: "bg-destructive",
  in_preparation: "bg-muted-foreground",
  paid: "bg-success",
  rejected: "bg-destructive",
  submitted: "bg-brand",
} satisfies Record<ClaimStatus, string>;

export function useClaimStatusPresentation(
  claimStatus: ClaimStatus | null,
  variant: "badge" | "row",
) {
  const t = useTranslations("claims");
  // Before the first save, a Claim in preparation has no stored row (ADR-0032).
  const status = claimStatus ?? "in_preparation";
  const label =
    variant === "badge" && status === "approved"
      ? t("review.status.approved")
      : t(`workspace.status.${status}`);
  const dotClass =
    variant === "row" && status === "submitted"
      ? "bg-primary"
      : dotClasses[status];

  return { status, label, dotClass };
}
