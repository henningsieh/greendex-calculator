"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { ChevronDownIcon } from "lucide-react";

import { cn } from "@/lib/utils";

import motion from "./motion.module.css";

export interface FilterSelectOption<T extends string> {
  value: T;
  label: string;
}

/**
 * A compact single-choice select for filter bars.
 *
 * ui-sdk renders the trigger and the popup list as our own DOM, so both carry
 * our tokens; the browser draws nothing. The list is styled here, not by the
 * operating system.
 */
export function FilterSelect<T extends string>({
  ariaLabel,
  testId,
  value,
  options,
  onChange,
  className,
}: {
  ariaLabel: string;
  testId: string;
  value: T;
  options: readonly FilterSelectOption<T>[];
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <Select
      items={[...options]}
      value={value}
      onValueChange={function (next) {
        onChange(next as T);
      }}
    >
      <SelectTrigger
        aria-label={ariaLabel}
        data-testid={testId}
        className={cn(
          "flex h-6.5 min-w-0 items-center justify-between gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          className,
        )}
      >
        <SelectValue />
        <ChevronDownIcon
          aria-hidden="true"
          className="size-3.5 shrink-0 text-muted-foreground"
        />
      </SelectTrigger>
      <SelectContent
        className={cn(
          motion.popup,
          "z-50 min-w-44 overflow-hidden rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg",
        )}
      >
        {options.map(function (option) {
          return (
            <SelectItem
              key={option.value}
              value={option.value}
              data-testid={`${testId}-option-${option.value}`}
              data-value={option.value}
              className="rounded-md px-2.5 py-1.5 text-xs text-popover-foreground select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground data-selected:font-semibold"
            >
              {option.label}
            </SelectItem>
          );
        })}
      </SelectContent>
    </Select>
  );
}
