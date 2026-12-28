"use client";
import { useLocale } from "@greendex/i18n/client";
import {
  CalendarDay,
  CalendarGrid,
  CalendarHeading,
  CalendarNext,
  CalendarPrevious,
  CalendarWeekday,
  CalendarWeekdays,
  CalendarWeeks,
  DatePicker,
  DatePickerClear,
  DatePickerContent,
  DatePickerHint,
  DatePickerInput,
  DatePickerTrigger,
} from "@ui-sdk/react/date-picker";
import { Label } from "@ui-sdk/react/label";
import {
  CalendarDaysIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  XIcon,
} from "lucide-react";
import { useId, useLayoutEffect, type ComponentProps } from "react";

import styles from "./date-field.module.css";
import motion from "./motion.module.css";

const iconButton =
  "grid size-8 shrink-0 place-items-center rounded-md border-none bg-transparent p-0 text-muted-foreground shadow-none hover:bg-primary/10 hover:text-primary focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none";

export function DateField({
  label,
  value,
  onChange,
  testId,
  disabled,
  inputProps,
  onParseErrorChange,
}: {
  label?: string;
  value: Date | null;
  onChange: (value: Date | null) => void;
  testId: string;
  disabled?: boolean;
  onParseErrorChange?: (invalid: boolean) => void;
  inputProps?: Pick<
    ComponentProps<typeof DatePickerInput>,
    | "id"
    | "ref"
    | "onBlur"
    | "aria-invalid"
    | "aria-required"
    | "aria-describedby"
  >;
}) {
  const locale = useLocale();
  const id = useId();
  return (
    <div className="grid min-w-0 gap-1.5">
      {label && (
        <Label className="text-xs font-medium" htmlFor={inputProps?.id ?? id}>
          {label}
        </Label>
      )}
      <DatePicker
        locale={locale}
        disabled={disabled}
        value={value?.toISOString().slice(0, 10) ?? null}
        onValueChange={(next) => {
          if (typeof next === "string" || next === null)
            onChange(next ? new Date(next) : null);
        }}
        className={styles.picker}
        render={
          onParseErrorChange &&
          ((props, { invalid }) => (
            <DatePickerRoot
              {...props}
              invalid={invalid}
              onParseErrorChange={onParseErrorChange}
            />
          ))
        }
      >
        <div className={styles.field}>
          <div className="relative min-w-0 flex-1">
            <DatePickerInput
              placeholder=" "
              id={id}
              aria-label={label}
              {...inputProps}
              data-testid={testId}
              className={styles.input}
            />
            <DatePickerHint className={styles.hint}>
              {(state) => state.placeholder}
            </DatePickerHint>
          </div>
          <DatePickerClear className={`${iconButton} data-empty:hidden`}>
            <XIcon aria-hidden className="size-4" />
          </DatePickerClear>
          <DatePickerTrigger
            data-testid={testId + "-trigger"}
            className={iconButton}
          >
            <CalendarDaysIcon aria-hidden className="size-4" />
          </DatePickerTrigger>
        </div>
        <DatePickerContent className={`${styles.popup} ${motion.popup}`}>
          <div className="col-span-full flex w-full items-center justify-between">
            <CalendarPrevious className={iconButton}>
              <ChevronLeftIcon aria-hidden className="size-4" />
            </CalendarPrevious>
            <CalendarHeading className="text-sm font-semibold" />
            <CalendarNext className={iconButton}>
              <ChevronRightIcon aria-hidden className="size-4" />
            </CalendarNext>
          </div>
          <CalendarGrid className="w-full">
            <CalendarWeekdays>
              {(index) => (
                <CalendarWeekday
                  index={index}
                  className="text-xs font-medium text-muted-foreground"
                />
              )}
            </CalendarWeekdays>
            <CalendarWeeks>
              {(cell) => <CalendarDay value={cell.date} className={styles.day} />}
            </CalendarWeeks>
          </CalendarGrid>
        </DatePickerContent>
      </DatePicker>
    </div>
  );
}

function DatePickerRoot({
  invalid,
  onParseErrorChange,
  ...props
}: ComponentProps<"div"> & {
  invalid: boolean;
  onParseErrorChange: (invalid: boolean) => void;
}) {
  useLayoutEffect(
    () => onParseErrorChange(invalid),
    [invalid, onParseErrorChange],
  );
  return <div {...props} />;
}
