"use client";

import { useCallback, useState } from "react";

import { DestinationColumn } from "@/features/shell/components/destination-column";
import {
  SidePanel,
  SidePanelTrigger,
} from "@/features/shell/components/side-panel";
import type { Destination } from "@/features/shell/types";
import { writePreference } from "@/lib/ui-preferences/browser";
import {
  SHELL_PANEL_MAX_WIDTH,
  SHELL_PANEL_MIN_WIDTH,
  shellPanelPreference,
  type ShellPanelState,
} from "@/lib/ui-preferences/definitions";
import { cn } from "@/lib/utils";

function clampWidth(width: number): number {
  return Math.min(
    SHELL_PANEL_MAX_WIDTH,
    Math.max(SHELL_PANEL_MIN_WIDTH, Math.round(width)),
  );
}

/**
 * The four surfaces: destinations, the middle's page area and the User's panel.
 *
 * The shell owns only what it can persist. Anything that belongs to a
 * destination — its list, its record — is rendered by the destination's own
 * layout, so navigating inside a destination never remounts the shell.
 */
export function ShellFrame({
  entries,
  initialPanel,
  panelTitle,
  panelContent,
  context,
  children,
}: {
  entries: readonly Destination[];
  initialPanel: ShellPanelState;
  panelTitle: string;
  panelContent?: React.ReactNode;
  context?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [panel, setPanel] = useState<ShellPanelState>(initialPanel);

  const updatePanel = useCallback(function (next: ShellPanelState) {
    setPanel(next);
    writePreference(shellPanelPreference, next);
  }, []);

  const resizePanel = useCallback(
    function (width: number) {
      updatePanel({ ...panel, width: clampWidth(width) });
    },
    [panel, updatePanel],
  );

  return (
    <div className="flex h-svh w-full overflow-hidden bg-background text-foreground">
      <DestinationColumn entries={entries} />

      <div className="flex min-w-0 flex-1">
        {context}
        <main
          data-shell-region="work"
          className={cn(
            "relative min-w-0 flex-1 overflow-y-auto",
            panel.open && panel.expanded ? "hidden" : "block",
          )}
        >
          {children}
          {panel.open ? null : (
            <SidePanelTrigger
              onOpen={function () {
                updatePanel({ ...panel, open: true });
              }}
            />
          )}
        </main>

        {panel.open ? (
          <SidePanel
            state={panel}
            title={panelTitle}
            onStateChange={updatePanel}
            onResize={resizePanel}
          >
            {panelContent}
          </SidePanel>
        ) : null}
      </div>
    </div>
  );
}
