import type { ReactNode, Ref } from "react";

export function SidePanel({
  scope,
  label,
  controls,
  children,
  ref,
}: {
  scope: "workspace" | "settings";
  label: string;
  controls: ReactNode;
  children: ReactNode;
  ref?: Ref<HTMLElement>;
}) {
  return (
    <aside
      ref={ref}
      aria-label={label}
      tabIndex={-1}
      data-shell-region="panel"
      data-shell-panel={scope}
      className="relative flex h-full min-w-0 shrink-0 flex-col border-l border-border bg-card outline-none"
    >
      <header className="flex min-h-14 shrink-0 items-center gap-2 border-b border-border px-3 py-2">
        {controls}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
    </aside>
  );
}
