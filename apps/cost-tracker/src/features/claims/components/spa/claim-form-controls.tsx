"use client";

import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@ui-sdk/react/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { ChevronDownIcon } from "lucide-react";
import { useEffect, useRef, type ReactNode, type Ref } from "react";

import { ErrorPresentation } from "@/lib/orpc/error-presentation";

import motion from "@/ui-sdk/motion.module.css";

export const claimInputClass =
  "min-h-10 w-full min-w-0 rounded-lg border border-border bg-background px-3 py-2 text-sm aria-invalid:border-destructive focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60";
export const claimActionClass =
  "inline-flex min-h-10 max-w-full items-center justify-center gap-2 rounded-lg border border-transparent px-4 py-2 text-sm font-medium whitespace-normal wrap-anywhere focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50";
export const claimPrimaryActionClass = `${claimActionClass} bg-primary text-primary-foreground enabled:hover:bg-primary/90`;
export const claimSecondaryActionClass = `${claimActionClass} border-border bg-background enabled:hover:bg-accent`;
export const claimSectionClass =
  "min-w-0 space-y-4 rounded-xl border border-border bg-card p-4";

export type ClaimFieldControlProps = {
  id: string;
  "data-testid": string;
  "aria-invalid": true | undefined;
  "aria-required": boolean;
  "aria-describedby": string | undefined;
};

export function ClaimField({
  id,
  label,
  error,
  hint,
  errorTestId,
  errorDataKey,
  required = true,
  children,
}: {
  id: string;
  label: string;
  error?: ReactNode;
  hint?: string;
  errorTestId?: string;
  errorDataKey?: string;
  required?: boolean;
  children: (props: ClaimFieldControlProps) => ReactNode;
}) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  return (
    <Field invalid={error ? true : undefined} className="grid min-w-0 gap-1.5">
      <FieldLabel htmlFor={id} className="text-sm font-medium wrap-anywhere">
        {label}{" "}
        {required && (
          <span aria-hidden className="text-destructive">
            *
          </span>
        )}
      </FieldLabel>
      {children({
        id,
        "data-testid": id,
        "aria-invalid": error ? true : undefined,
        "aria-required": required,
        "aria-describedby":
          [hintId, errorId].filter(Boolean).join(" ") || undefined,
      })}
      {hint && (
        <FieldDescription id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </FieldDescription>
      )}
      {error && (
        <FieldError
          match
          role="alert"
          data-error-key={errorDataKey}
          data-testid={errorTestId}
          id={errorId}
          className="text-xs wrap-anywhere text-destructive"
        >
          {error}
        </FieldError>
      )}
    </Field>
  );
}

export function ClaimSelectField<Value extends string>({
  id,
  label,
  value,
  options,
  onValueChange,
  onBlur,
  inputRef,
  error,
  hint,
  disabled,
  placeholder,
  required = true,
}: {
  id: string;
  label: string;
  value: Value | "";
  options: readonly { value: Value; label: string; disabled?: boolean }[];
  onValueChange: (value: Value) => void;
  onBlur?: () => void;
  inputRef?: Ref<HTMLButtonElement>;
  error?: ReactNode;
  hint?: string;
  disabled?: boolean;
  placeholder?: string;
  required?: boolean;
}) {
  return (
    <ClaimField
      id={id}
      label={label}
      error={error}
      hint={hint}
      required={required}
    >
      {(props) => (
        <Select<Value>
          items={[...options]}
          value={value || null}
          placeholder={placeholder ?? label}
          disabled={disabled}
          onValueChange={(next) => {
            if (next) onValueChange(next);
          }}
        >
          <SelectTrigger
            {...props}
            ref={inputRef}
            onBlur={onBlur}
            className={`${claimInputClass} flex items-center justify-between gap-2 text-start`}
          >
            <SelectValue>
              {({ label: selectedLabel }) => (
                <span className="min-w-0 wrap-anywhere">
                  {selectedLabel || placeholder || label}
                </span>
              )}
            </SelectValue>
            <ChevronDownIcon
              aria-hidden
              className="size-4 shrink-0 text-muted-foreground"
            />
          </SelectTrigger>
          <SelectContent
            className={`${motion.popup} z-50 max-h-(--available-height) min-w-(--anchor-width) overflow-y-auto rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg`}
          >
            {options.map((option) => (
              <SelectItem
                key={option.value}
                value={option.value}
                label={option.label}
                disabled={option.disabled}
                data-testid={`${id}-option-${option.value}`}
                className="rounded-md px-2.5 py-2 text-sm wrap-anywhere select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground data-selected:font-semibold data-disabled:opacity-50"
              >
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </ClaimField>
  );
}

export function ClaimErrorAlert({
  error,
}: {
  error: { error: unknown; httpStatus?: number } | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error) ref.current?.focus();
  }, [error]);
  if (!error) return null;
  return (
    <div
      ref={ref}
      role="alert"
      tabIndex={-1}
      className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <ErrorPresentation error={error.error} httpStatus={error.httpStatus} />
    </div>
  );
}
