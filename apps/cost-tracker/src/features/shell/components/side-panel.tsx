import { getTranslations } from "@greendex/i18n/server";

import { PanelControls } from "@/features/shell/components/panel-controls";
import type { ShellPanelState } from "@/lib/ui-preferences/definitions";

/**
 * The User's side panel: server-rendered chrome, one client leaf for its
 * controls. Whether it exists at all comes from the cookie the layout read.
 */
export async function SidePanel({
  state,
  panelTitle,
  children,
}: {
  state: ShellPanelState;
  panelTitle: string;
  children: React.ReactNode;
}) {
  const t = await getTranslations("shell");

  return (
    <aside
      aria-label={panelTitle}
      tabIndex={-1}
      data-shell-region="panel"
      data-shell-panel="region"
      className="relative flex h-full min-w-0 shrink-0 flex-col border-l border-border bg-card outline-none"
    >
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-3">
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">
          {panelTitle}
        </h2>
        <PanelControls state={state} />
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {children ?? (
          <p className="text-sm text-muted-foreground">{t("panel.empty")}</p>
        )}
      </div>
    </aside>
  );
}
