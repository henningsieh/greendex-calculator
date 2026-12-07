import { getTranslations } from "@greendex/i18n/server";

import type { ClaimStatus } from "@/features/claims/types";

const DOT: Record<ClaimStatus, string> = {
  approved: "bg-success",
  correction_requested: "bg-destructive",
  in_preparation: "bg-muted-foreground",
  paid: "bg-success",
  rejected: "bg-destructive",
  submitted: "bg-primary",
};

/** Claim status as text and dot, owned by the shell's own components. */
export async function ClaimStatusRow({ status }: { status: ClaimStatus }) {
  const t = await getTranslations("claims.workspace.status");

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
