"use client";

import { useTranslations } from "@greendex/i18n/client";
import { ArrowUpRightIcon } from "lucide-react";
import type { ComponentProps } from "react";

import { partnershipClaimReviewPath } from "@/app/paths";
import { ButtonLink, buttonLinkClassName } from "@/components/button-link";
import { EntityIcon } from "@/components/entity-icon";
import { Skeleton } from "@/components/ui/skeleton";
import { viewTransitionType } from "@/lib/view-transitions";

/**
 * Navigation into a submitted Claim's review page. Labelled with the
 * destination ("Claim review"), not the action, because it navigates: the
 * decision verbs live on the review page's own buttons. The shared
 * `ButtonLink` supplies the look and the trailing arrow; this module only adds
 * the Claim entity icon, the label, and the destination, so the queue, the
 * queue's card footer, and the Hosted Project workspace stay identical.
 */
export function ClaimReviewLink({
  className,
  density = "default",
  describedBy,
  loading,
  partnershipId,
  testId,
}: {
  className?: string;
  density?: ComponentProps<typeof ButtonLink>["density"];
  describedBy?: string;
  testId?: string;
} & (
  | { loading: true; partnershipId?: never }
  | { loading?: false; partnershipId: string }
)) {
  const t = useTranslations("claims.link");
  const icon = <EntityIcon className="size-3.5 shrink-0" entity="claim" />;
  const label = t("claimReview");

  if (loading) {
    return (
      <span
        aria-hidden="true"
        className={buttonLinkClassName(density, "relative")}
      >
        <span className="invisible contents">
          {icon}
          {label}
          <ArrowUpRightIcon className="size-3.5 shrink-0" />
        </span>
        <Skeleton className="absolute inset-0" data-testid="loading-skeleton" />
      </span>
    );
  }

  return (
    <ButtonLink
      className={className}
      density={density}
      describedBy={describedBy}
      href={partnershipClaimReviewPath(partnershipId)}
      icon={icon}
      testId={testId}
      transitionTypes={[viewTransitionType.forward]}
    >
      {label}
    </ButtonLink>
  );
}
