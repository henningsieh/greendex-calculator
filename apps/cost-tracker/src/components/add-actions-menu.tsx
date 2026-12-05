"use client";

import { ChevronDownIcon, PlusIcon } from "lucide-react";
import type { ReactNode } from "react";

import { InvisibleLabelSkeleton } from "@/components/invisible-label-skeleton";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const narrowLabelSizing =
  "max-[400px]:h-auto max-[400px]:min-h-10 max-[400px]:max-w-full max-[400px]:whitespace-normal";
const smallAppearance = { size: "xs", variant: "outline" } as const;

function AddActionsLabel({
  label,
  pending = false,
  small = false,
}: {
  label: string;
  pending?: boolean;
  small?: boolean;
}) {
  const iconClassName = small ? "size-3" : undefined;

  return (
    <>
      <PlusIcon aria-hidden="true" className={iconClassName} />
      <span className="min-w-0 wrap-anywhere">
        {pending ? (
          <InvisibleLabelSkeleton>{label}</InvisibleLabelSkeleton>
        ) : (
          label
        )}
      </span>
      <ChevronDownIcon aria-hidden="true" className={iconClassName} />
    </>
  );
}

export function SmallAddActionsMenuSkeleton({
  label,
  testId,
}: {
  label: string;
  testId: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={buttonVariants(smallAppearance)}
      data-testid={testId}
      inert
    >
      <AddActionsLabel label={label} pending small />
    </span>
  );
}

export function AddActionsMenu({
  label,
  items,
  small = false,
  compact = false,
  wrapOnNarrow = false,
  testId,
  disabled = false,
}: {
  label: string;
  items: {
    label: string;
    icon: ReactNode;
    onSelect: () => void;
    testId?: string;
  }[];
  small?: boolean;
  compact?: boolean;
  wrapOnNarrow?: boolean;
  testId?: string;
  disabled?: boolean;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            className={
              compact
                ? // eslint-disable-next-line shadcn/no-restyle -- Keep the compact trigger and its focus ring inside narrow cards.
                  "h-auto min-h-9 max-w-full py-2 whitespace-normal"
                : wrapOnNarrow
                  ? narrowLabelSizing
                  : undefined
            }
            data-testid={testId}
            size={small ? smallAppearance.size : compact ? "sm" : "default"}
            type="button"
            variant={small ? smallAppearance.variant : "default"}
            disabled={disabled}
          />
        }
      >
        <AddActionsLabel label={label} small={small} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-max max-w-[calc(100vw-2rem)]">
        <DropdownMenuGroup>
          {items.map((item) => (
            <DropdownMenuItem
              key={item.label}
              data-testid={item.testId}
              onClick={item.onSelect}
            >
              {item.icon}
              {item.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
