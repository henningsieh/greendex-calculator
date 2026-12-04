"use client";

import { useRef } from "react";

import { Button } from "@/components/ui/button";
import { usePartnerGuideAction } from "@/features/partnerships/components/partner-guide-dialog";
import { PartnershipActionsSkeleton } from "@/features/partnerships/components/partnership-actions-loading";
import { cn } from "@/lib/utils";

/**
 * Header action fallback for `/partners`: the shared partnership action
 * skeleton bar plus the live guide trigger (which never suspends, so it
 * stays mounted and clickable while the other two resolve).
 */
export function PartnerPageActionsLoading() {
  const guide = usePartnerGuideAction();
  const guideButton = useRef<HTMLButtonElement>(null);
  return (
    <PartnershipActionsSkeleton>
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
    </PartnershipActionsSkeleton>
  );
}
