"use client";
import { Button } from "@ui-sdk/react/button";
import { Checkbox, CheckboxIndicator } from "@ui-sdk/react/checkbox";
import { Input, InputGroup, InputClear } from "@ui-sdk/react/input";
import { Label } from "@ui-sdk/react/label";
import { CheckIcon, SearchIcon, XIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/utils";
import { useActivationPop } from "@/ui-sdk/interaction-motion";

import motion from "./motion.module.css";

export function ListButton({
  className,
  ...props
}: ComponentProps<typeof Button>) {
  return (
    <Button
      className={cn(
        "inline-flex size-auto min-h-9 max-w-full min-w-9 items-center justify-center gap-1.5 rounded-lg border border-transparent bg-transparent px-2.5 text-xs font-medium whitespace-normal text-foreground shadow-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-default disabled:opacity-40 aria-expanded:border-primary/30 aria-expanded:bg-primary/10 aria-expanded:text-primary aria-pressed:border-primary/30 aria-pressed:bg-primary/10 aria-pressed:text-primary [&_svg]:size-4 [&_svg]:shrink-0",
        className,
      )}
      {...props}
    />
  );
}
export function ListPanelHeader({
  title,
  action,
  disabled,
  onReset,
  testId,
}: {
  title: string;
  action: string;
  disabled: boolean;
  onReset: () => void;
  testId: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-sm font-semibold">{title}</h3>
      <ListButton
        className="text-primary enabled:hover:bg-primary/10 disabled:hover:bg-transparent"
        disabled={disabled}
        onClick={onReset}
        data-testid={testId}
      >
        {action}
      </ListButton>
    </div>
  );
}

export function ListChoice({
  children,
  checked,
  onChange,
  disabled,
  testId,
}: {
  children: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  testId?: string;
}) {
  const check = useActivationPop<SVGSVGElement>(checked, 0.85, 1.08);
  return (
    <Label className="flex min-h-9 min-w-0 items-center gap-2 rounded-md px-2 text-sm hover:bg-muted has-disabled:opacity-50">
      <Checkbox
        checked={checked}
        disabled={disabled}
        data-testid={testId}
        onCheckedChange={(value) => onChange(value === true)}
        className={cn(
          motion.choice,
          "grid size-4 shrink-0 place-items-center rounded-sm border border-muted-foreground focus-visible:ring-2 focus-visible:ring-ring data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground",
        )}
      >
        <CheckboxIndicator keepMounted className="data-unchecked:invisible">
          <CheckIcon ref={check} aria-hidden className="size-3" />
        </CheckboxIndicator>
      </Checkbox>
      <span className="min-w-0 wrap-anywhere">{children}</span>
    </Label>
  );
}
export function ListSearch({
  label,
  clearLabel,
  value,
  onChange,
  testId,
  className,
}: {
  label: string;
  clearLabel: string;
  value: string;
  onChange: (value: string) => void;
  testId: string;
  className?: string;
}) {
  return (
    <InputGroup
      className={cn(
        "flex min-h-9 min-w-0 flex-1 items-center gap-2 rounded-lg border border-input bg-background px-2.5 focus-within:ring-2 focus-within:ring-ring",
        className,
      )}
    >
      <SearchIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      <Input
        aria-label={label}
        placeholder={label}
        data-testid={testId}
        value={value}
        maxLength={120}
        onValueChange={onChange}
        className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
      />
      <InputClear
        aria-label={clearLabel}
        className="rounded-sm p-1 hover:bg-muted data-hidden:hidden"
      >
        <XIcon aria-hidden className="size-4" />
      </InputClear>
    </InputGroup>
  );
}
