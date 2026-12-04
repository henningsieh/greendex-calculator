"use client";

import { useTranslations } from "@greendex/i18n/client";
import { InfoIcon, LinkIcon, MailPlusIcon } from "lucide-react";

import { InvisibleLabelSkeleton } from "@/components/invisible-label-skeleton";
import { Button } from "@/components/ui/button";

/**
 * Header action fallback for `/partners`, mirroring `PartnershipActions`
 * (`pageActions`) exactly like `ProjectScopeTabsLoading` mirrors its tabs:
 * the same single `flex min-w-0 flex-wrap items-center gap-2` bar with the
 * same three buttons (invite primary, assign outline, guide outline), each
 * keeping its real icon + label rendered invisible with a skeleton bar
 * painted over it (`absolute inset-0`). Button boxes are therefore exactly
 * as wide as the resolved actions in every locale, so the bar wraps (or
 * not) identically and the header below never jumps by a line break.
 */
export function PartnerPageActionsLoading() {
  const t = useTranslations("partnerships");
  const actions = [
    {
      id: "new-setup-link",
      label: t("setup.invitePartner"),
      icon: <MailPlusIcon aria-hidden="true" />,
      variant: "default" as const,
    },
    {
      id: "assign-organization",
      label: t("setup.assignPartner"),
      icon: <LinkIcon aria-hidden="true" />,
      variant: "outline" as const,
    },
    {
      id: "partner-guide-trigger",
      label: t("partnerOrganizations.guide.dialogTrigger"),
      icon: <InfoIcon aria-hidden="true" />,
      variant: "outline" as const,
    },
  ];
  return (
    <div
      aria-hidden="true"
      className="relative flex min-w-0 flex-wrap items-center gap-2"
    >
      {actions.map((action) => (
        <Button
          key={action.id}
          // oxlint-disable-next-line shadcn/no-restyle -- Page actions must wrap long labels at high zoom.
          className="h-auto min-h-10 max-w-full text-start whitespace-normal"
          disabled
          type="button"
          variant={action.variant}
        >
          <InvisibleLabelSkeleton className="inline-flex items-center gap-1.5">
            {action.icon}
            <span className="min-w-0 wrap-anywhere">{action.label}</span>
          </InvisibleLabelSkeleton>
        </Button>
      ))}
    </div>
  );
}
