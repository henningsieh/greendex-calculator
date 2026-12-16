import type { ReactNode, Ref } from "react";

export function SidePanel({
  scope,
  title,
  controls,
  children,
  ref,
  hideTitle = false,
}: {
  scope: "workspace" | "settings";
  title: string;
  controls: ReactNode;
  children: ReactNode;
  ref?: Ref<HTMLElement>;
  hideTitle?: boolean;
}) {
  return (
    <aside
      ref={ref}
      aria-label={title}
      tabIndex={-1}
      data-shell-region="panel"
      data-shell-panel={scope}
      className="relative flex h-full min-w-0 shrink-0 flex-col border-l border-border bg-card outline-none"
    >
      <header className="flex min-h-14 shrink-0 items-center gap-2 border-b border-border px-3 py-2">
        <h2
          className={
            hideTitle
              ? "sr-only"
              : "min-w-0 flex-1 text-sm font-semibold wrap-anywhere text-foreground"
          }
        >
          {title}
        </h2>
        {hideTitle && <div className="flex-1" />}
        {controls}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
    </aside>
  );
}
