import type { ThemeValue } from "@/lib/themes";

export function ThemePreview({ theme }: { theme: ThemeValue }) {
  return (
    <span className={theme} aria-hidden="true" data-theme-preview={theme}>
      <span className="grid h-14 grid-cols-[1fr_2fr] overflow-hidden rounded-lg border border-border bg-background @sm:h-24">
        <span className="flex flex-col gap-1 border-e border-sidebar-border bg-sidebar p-1.5 @sm:gap-1.5 @sm:p-3">
          <span className="mb-1 h-1 w-2/3 rounded-sm bg-brand @sm:h-1.5" />
          <span className="h-1.5 rounded-sm bg-sidebar-accent @sm:h-3" />
          <span className="h-0.5 w-3/4 rounded-sm bg-muted-foreground/45 @sm:h-1" />
          <span className="h-0.5 w-1/2 rounded-sm bg-muted-foreground/35 @sm:h-1" />
        </span>
        <span className="flex min-w-0 flex-col gap-1.5 p-1.5 @sm:gap-2 @sm:p-3">
          <span className="flex items-center justify-between gap-1">
            <span className="h-0.5 w-1/3 rounded-sm bg-foreground/70 @sm:h-1.5" />
            <span className="h-1.5 w-2.5 rounded-sm bg-primary @sm:h-3 @sm:w-8" />
          </span>
          <span className="grid flex-1 grid-rows-3 overflow-hidden rounded-sm border border-border bg-card">
            <span className="bg-muted" />
            <span className="flex items-center border-t border-border px-1 @sm:px-2">
              <span className="h-0.5 w-2/3 rounded-sm bg-muted-foreground/45 @sm:h-1" />
            </span>
            <span className="flex items-center border-t border-border px-1 @sm:px-2">
              <span className="h-0.5 w-1/2 rounded-sm bg-muted-foreground/45 @sm:h-1" />
            </span>
          </span>
        </span>
      </span>
    </span>
  );
}
