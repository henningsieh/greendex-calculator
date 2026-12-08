import { cn } from "@/lib/utils";

/** The only status tones the app uses; colours come from theme tokens. */
export type StatusTone = "attention" | "success" | "muted";

const TONES: Record<StatusTone, string> = {
  attention: "border-primary/35 bg-primary/10 text-primary",
  success: "border-success/35 bg-success/10 text-success",
  muted: "border-border bg-muted text-muted-foreground",
};

/**
 * A status pill: a colour and a shape, nothing else.
 *
 * It knows no domain vocabulary and reads no messages; a feature decides which
 * tone a status has and what the label says. That keeps this file reusable and
 * keeps feature language out of src/ui-sdk.
 */
export function StatusPill({
  tone,
  compact = false,
  className,
  children,
  ...props
}: React.ComponentProps<"span"> & {
  tone: StatusTone;
  compact?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border font-medium whitespace-nowrap",
        compact ? "px-1.5 py-0.5 text-[0.6875rem]" : "px-2.5 py-0.5 text-xs",
        TONES[tone],
        className,
      )}
      {...props}
    >
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}
