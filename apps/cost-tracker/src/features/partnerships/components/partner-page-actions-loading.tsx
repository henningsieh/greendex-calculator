"use client";

import { useTranslations } from "@greendex/i18n/client";
import { LinkIcon, MailPlusIcon } from "lucide-react";
import { useRef, type ReactNode } from "react";

import { InvisibleLabelSkeleton } from "@/components/invisible-label-skeleton";
import { Button } from "@/components/ui/button";
import { usePartnerGuideAction } from "@/features/partnerships/components/partner-guide-dialog";
import { cn } from "@/lib/utils";

/**
 * Header action fallback for `/partners`, mirroring `PartnershipActions`
 * (`pageActions`) exactly like `ProjectScopeTabsLoading` mirrors its tabs:
 * the same single `flex min-w-0 flex-wrap items-center gap-2` bar with the
 * same three buttons in one bar (invite + assign sketched, guide live):
 * the sketched buttons keep their real icon + label rendered invisible
 * with a skeleton bar painted over it (`absolute inset-0`), so their boxes
 * are exactly as wide as the resolved actions in every locale and the bar
 * wraps (or not) identically — the header below never jumps by a line
 * break. The guide trigger never suspends, so it stays mounted and
 * clickable while the other two resolve (`independent gates`).
 */
export function PartnerPageActionsLoading() {
  const t = useTranslations("partnerships");
  const guide = usePartnerGuideAction();
  const guideButton = useRef<HTMLButtonElement>(null);
  const actions: {
    id: string;
    label: string;
    icon: ReactNode;
    variant: "default" | "outline";
  }[] = [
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
      {guide && guide.kind === "command" && (
        <Button
          ref={guideButton}
          // oxlint-disable-next-line shadcn/no-restyle -- Page actions must wrap long labels at high zoom.
          className={cn(
            "h-auto min-h-10 max-w-full text-start whitespace-normal",
            "ml-auto",
          )}
          data-testid={guide.id}
          onClick={() => guide.onSelect(() => guideButton.current)}
          type="button"
          variant="ghost"
        >
          {guide.icon}
          <span className="min-w-0 wrap-anywhere">{guide.label}</span>
        </Button>
      )}
    </div>
  );
}
