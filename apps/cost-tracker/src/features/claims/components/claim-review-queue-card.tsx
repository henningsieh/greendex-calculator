"use client";

import { useTranslations } from "@greendex/i18n/client";
import { useDateFormat } from "@greendex/i18n/datetime/client";

import { projectPath } from "@/app/paths";
import { RegisterCard } from "@/components/register-card";
import { ClaimReviewLink } from "@/features/claims/components/claim-review-link";
import { ClaimStatusBadge } from "@/features/claims/components/claim-status-badge";
import type { ClaimQueueRow } from "@/features/claims/types";
import { Link } from "@/lib/i18n/routing";
import { viewTransitionType } from "@/lib/view-transitions";

export function ClaimReviewQueueCard({ row }: { row: ClaimQueueRow }) {
  const t = useTranslations("claims.queue");
  const dateFormat = useDateFormat();
  const submitted = dateFormat.format(row.submittedAt, "date.medium");

  // The shared register wraps long names instead of truncating them, so a
  // dense queue card grows rather than hiding its destination.
  return (
    <RegisterCard
      data-claim-row={row.partnershipId}
      title={
        <Link
          className="link-prose"
          data-testid={`claim-project-${row.partnershipId}-card`}
          href={projectPath(row.projectId)}
          transitionTypes={[viewTransitionType.forward]}
        >
          {row.projectName}
        </Link>
      }
      status={<ClaimStatusBadge status="submitted" />}
      details={[
        {
          id: "partner",
          label: t("columns.partner"),
          value: row.organizationName,
        },
        {
          id: "submitted",
          label: t("columns.submitted"),
          value: submitted,
          mono: true,
        },
        {
          id: "reimbursement",
          label: t("columns.estimatedReimbursement"),
          value: `${row.reimbursementAmountEur} ${t("currencyEur")}`,
          mono: true,
        },
      ]}
      footer={
        <ClaimReviewLink
          partnershipId={row.partnershipId}
          testId={`review-claim-${row.partnershipId}-card`}
        />
      }
    />
  );
}
