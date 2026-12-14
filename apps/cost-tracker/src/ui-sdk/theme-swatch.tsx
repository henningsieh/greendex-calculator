import { cn } from "cn";

import { THEMES } from "@/lib/themes";

/** The ring keeps the registry's preview colors visible against similar menu backgrounds. */
export function ThemeSwatch({
  value,
  className,
}: {
  value: string;
  className?: string;
}) {
  const swatch = THEMES.find((entry) => entry.value === value)?.swatch;

  return (
    <span
      aria-hidden="true"
      className={cn(
        "size-3 shrink-0 rounded-full ring-1 ring-foreground/25 ring-inset",
        className,
      )}
      style={swatch ? { backgroundColor: swatch } : undefined}
    />
  );
}
