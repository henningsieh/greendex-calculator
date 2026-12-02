"use client";

import { ChevronDownIcon, PlusIcon } from "lucide-react";
import type { ReactNode } from "react";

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

function AddActionsLabel({ label }: { label: string }) {
  return (
    <>
      <PlusIcon aria-hidden="true" />
      {label}
      <ChevronDownIcon aria-hidden="true" />
    </>
  );
}

export function AddActionsMenuPlaceholder({ label }: { label: string }) {
  return (
    <span
      aria-hidden="true"
      data-slot="add-actions-placeholder"
      className={buttonVariants({
        className: ["pointer-events-none opacity-50", narrowLabelSizing],
      })}
    >
      <AddActionsLabel label={label} />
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
                  "max-[400px]:h-auto max-[400px]:min-h-9 max-[400px]:max-w-full max-[400px]:py-2 max-[400px]:whitespace-normal"
                : wrapOnNarrow
                  ? narrowLabelSizing
                  : undefined
            }
            data-testid={testId}
            size={small ? "xs" : compact ? "sm" : "default"}
            type="button"
            variant={small ? "outline" : "default"}
            disabled={disabled}
          />
        }
      >
        <AddActionsLabel label={label} />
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
