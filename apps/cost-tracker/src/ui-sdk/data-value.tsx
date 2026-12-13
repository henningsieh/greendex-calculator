"use client";
import { useFormatter } from "@greendex/i18n/client";
import { useDateFormat } from "@greendex/i18n/datetime/client";

const numeric = "font-mono text-xs font-medium tabular-nums";
export function Count({ value }: { value: number }) {
  const format = useFormatter();
  return <span className={numeric}>{format.number(value)}</span>;
}
export function DateValue({ value }: { value: Date }) {
  const format = useDateFormat();
  return (
    <time className={numeric} dateTime={value.toISOString().slice(0, 10)}>
      {format.format(value, "date.medium")}
    </time>
  );
}
