"use client";

import { useTranslations } from "@greendex/i18n/client";
import { Button } from "@ui-sdk/react/button";
import {
  ChevronLeftIcon,
  Maximize2Icon,
  Minimize2Icon,
  XIcon,
} from "lucide-react";
import { useCallback, type KeyboardEvent, type PointerEvent } from "react";

import {
  SHELL_PANEL_MAX_WIDTH,
  SHELL_PANEL_MIN_WIDTH,
  type ShellPanelState,
} from "@/lib/ui-preferences/definitions";
import { cn } from "@/lib/utils";

const RESIZE_STEP = 24;

/**
 * The User's side panel.
 *
 * Open state, width and full-width state belong to the User, not to a link, and
 * they are reported upwards so the shell can persist them. The panel shows what
 * the current scope offers; when a scope offers nothing it says so instead of
 * disappearing, so the surface never moves under the pointer.
 */
export function SidePanel({
  state,
  title,
  children,
  onStateChange,
  onResize,
}: {
  state: ShellPanelState;
  title: string;
  children: React.ReactNode;
  onStateChange: (next: ShellPanelState) => void;
  onResize: (width: number) => void;
}) {
  const t = useTranslations("shell");
  const toggleExpanded = useCallback(
    function () {
      onStateChange({ ...state, expanded: !state.expanded });
    },
    [onStateChange, state],
  );
  const close = useCallback(
    function () {
      onStateChange({ ...state, open: false, expanded: false });
    },
    [onStateChange, state],
  );

  function handleResizeKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const delta = event.key === "ArrowRight" ? -RESIZE_STEP : RESIZE_STEP;
    onResize(state.width + delta);
  }

  function handleResizeStart(event: PointerEvent<HTMLDivElement>) {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = state.width;
    const target = event.currentTarget;
    target.setPointerCapture(event.pointerId);

    function move(moveEvent: globalThis.PointerEvent) {
      onResize(startWidth - (moveEvent.clientX - startX));
    }
    function end() {
      target.removeEventListener("pointermove", move);
      target.removeEventListener("pointerup", end);
      target.removeEventListener("pointercancel", end);
    }
    target.addEventListener("pointermove", move);
    target.addEventListener("pointerup", end);
    target.addEventListener("pointercancel", end);
  }

  return (
    <aside
      aria-label={title}
      data-shell-region="panel"
      data-expanded={state.expanded ? "true" : undefined}
      style={state.expanded ? undefined : { width: state.width }}
      className={cn(
        "relative flex h-full min-w-0 flex-col border-l border-border bg-background",
        state.expanded ? "flex-1" : "shrink-0",
      )}
    >
      {/* The resize handle is an ARIA separator with range values, which no
          native element expresses: jsx-a11y/prefer-tag-over-role would pick
          <hr>, which cannot carry aria-valuenow. Same justified exception as
          components/brand/star-wreath.tsx. */}
      {state.expanded ? null : (
        // eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- no native element carries separator range semantics
        <div
          role="separator"
          tabIndex={0}
          aria-orientation="vertical"
          aria-label={title}
          aria-valuemin={SHELL_PANEL_MIN_WIDTH}
          aria-valuemax={SHELL_PANEL_MAX_WIDTH}
          aria-valuenow={state.width}
          onPointerDown={handleResizeStart}
          onKeyDown={handleResizeKey}
          className="absolute inset-y-0 -left-1 z-10 w-2 cursor-col-resize rounded-full transition-colors hover:bg-primary/40 focus-visible:bg-primary/40 focus-visible:outline-none"
        />
      )}

      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-3">
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">
          {title}
        </h2>
        <Button
          aria-label={state.expanded ? t("panel.restore") : t("panel.expand")}
          data-testid="shell-panel-expand"
          onClick={toggleExpanded}
          className="flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {state.expanded ? (
            <Minimize2Icon aria-hidden="true" className="size-4" />
          ) : (
            <Maximize2Icon aria-hidden="true" className="size-4" />
          )}
        </Button>
        <Button
          aria-label={t("panel.close")}
          data-testid="shell-panel-close"
          onClick={close}
          className="flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <XIcon aria-hidden="true" className="size-4" />
        </Button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {children ?? (
          <p className="text-sm text-muted-foreground">{t("panel.empty")}</p>
        )}
      </div>
    </aside>
  );
}

/** The affordance that opens the panel while it is closed. */
export function SidePanelTrigger({ onOpen }: { onOpen: () => void }) {
  const t = useTranslations("shell");
  return (
    <Button
      aria-label={t("panel.open")}
      data-testid="shell-panel-open"
      onClick={onOpen}
      className="absolute top-4 right-0 z-10 flex items-center gap-1 rounded-l-lg border border-r-0 border-border bg-muted px-1.5 py-2.5 text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <ChevronLeftIcon aria-hidden="true" className="size-4" />
    </Button>
  );
}
