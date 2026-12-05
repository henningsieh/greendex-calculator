"use client";

import { useTranslations } from "@greendex/i18n/client";
import { useDateFormat } from "@greendex/i18n/datetime/client";

import { projectPath } from "@/app/paths";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ClaimReviewLink } from "@/features/claims/components/claim-review-link";
import { ClaimStatusBadge } from "@/features/claims/components/claim-status-badge";
import type { ClaimQueueRow } from "@/features/claims/types";
import { Link } from "@/lib/i18n/routing";
import { viewTransitionType } from "@/lib/view-transitions";

export function ClaimReviewQueueCard({ row }: { row: ClaimQueueRow }) {
  const t = useTranslations("claims.queue");
  const dateFormat = useDateFormat();
  const submitted = dateFormat.format(row.submittedAt, "date.medium");

  return (
    <Card
      data-claim-row={row.partnershipId}
      variant="ember"
      // eslint-disable-next-line shadcn/no-restyle -- Match the dense register card spacing.
      className="relative gap-0 px-0 pt-0 pb-3 focus-within:border-primary-border"
    >
      <CardHeader className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 px-4 pt-3.5">
        <div className="min-h-[2lh] text-sm font-medium [&>a]:after:absolute [&>a]:after:inset-0">
          <Link
            className="line-clamp-2 wrap-anywhere link-prose"
            data-testid={`claim-project-${row.partnershipId}-card`}
            href={projectPath(row.projectId)}
            title={row.projectName}
            transitionTypes={[viewTransitionType.forward]}
          >
            {row.projectName}
          </Link>
        </div>
        <ClaimStatusBadge status="submitted" />
      </CardHeader>
      <CardContent className="mt-2 px-4">
        <dl className="grid grid-cols-[minmax(5.5rem,0.7fr)_minmax(0,1.3fr)] items-start gap-x-4 gap-y-1 border-t border-border/60 pt-2 text-xs">
          <dt className="wrap-anywhere text-muted-foreground">
            {t("columns.partner")}
          </dt>
          <dd className="min-w-0 text-right">
            <span className="block truncate" title={row.organizationName}>
              {row.organizationName}
            </span>
          </dd>
          <dt className="wrap-anywhere text-muted-foreground">
            {t("columns.submitted")}
          </dt>
          <dd className="flex min-w-0 justify-end text-right">
            <span className="min-w-0 rounded-sm border border-border/60 bg-muted/50 px-1.5 py-0.5 font-mono text-[11px] tabular-nums">
              <span className="block truncate" title={submitted}>
                {submitted}
              </span>
            </span>
          </dd>
          <dt className="wrap-anywhere text-muted-foreground">
            {t("columns.estimatedReimbursement")}
          </dt>
          <dd className="min-w-0 text-right tabular-nums">
            <span
              className="block truncate"
              title={`${row.reimbursementAmountEur} ${t("currencyEur")}`}
            >
              {`${row.reimbursementAmountEur} ${t("currencyEur")}`}
            </span>
          </dd>
        </dl>
      </CardContent>
      <div className="mt-auto">
        <div className="relative mx-4 mt-2 border-t border-border/60 pt-1.5 text-right">
          <ClaimReviewLink
            partnershipId={row.partnershipId}
            testId={`review-claim-${row.partnershipId}-card`}
          />
        </div>
      </div>
    </Card>
  );
}
