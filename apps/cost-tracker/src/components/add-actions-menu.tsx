"use client";

import { ChevronDownIcon, PlusIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function AddActionsMenu({
  label,
  items,
  small = false,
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
  testId?: string;
  disabled?: boolean;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            data-testid={testId}
            size={small ? "xs" : "default"}
            type="button"
            variant={small ? "outline" : "default"}
            disabled={disabled}
          />
        }
      >
        <PlusIcon aria-hidden="true" />
        {label}
        <ChevronDownIcon aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-max max-w-[calc(100vw-2rem)]">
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
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
