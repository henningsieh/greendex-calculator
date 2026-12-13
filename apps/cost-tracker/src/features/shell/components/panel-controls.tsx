"use client";

import { useTranslations } from "@greendex/i18n/client";
import { Button } from "@ui-sdk/react/button";
import {
  ChevronLeftIcon,
  Maximize2Icon,
  Minimize2Icon,
  XIcon,
} from "lucide-react";
import { useCallback, useRef, type PointerEvent } from "react";

import { writePreference } from "@/lib/ui-preferences/browser";
import {
  SHELL_PANEL_DEFAULT_WIDTH,
  SHELL_PANEL_MAX_WIDTH,
  SHELL_PANEL_MIN_WIDTH,
  shellPanelPreference,
  type ShellPanelState,
} from "@/lib/ui-preferences/definitions";
import { cn } from "@/lib/utils";

import motion from "@/ui-sdk/motion.module.css";

type ShellState = { open: boolean; width: number; expanded: boolean };

/**
 * The panel's controls. A client leaf, and nothing more: it never renders the
 * shell, it only writes the cookie and the state attributes the CSS reads.
 *
 * Progressively enhanced on purpose — without JavaScript the panel stays in the
 * state the server rendered from the cookie.
 */
function readState(root: HTMLElement): ShellState {
  const parsedWidth = Number.parseFloat(
    root.style.getPropertyValue("--panel-width"),
  );

  return {
    open: root.dataset.panel === "open",
    width: Number.isFinite(parsedWidth)
      ? Math.min(
          SHELL_PANEL_MAX_WIDTH,
          Math.max(SHELL_PANEL_MIN_WIDTH, Math.round(parsedWidth)),
        )
      : SHELL_PANEL_DEFAULT_WIDTH,
    expanded: root.dataset.panelExpanded === "true",
  };
}

function applyState(root: HTMLElement, state: ShellState) {
  root.dataset.panel = state.open ? "open" : "closed";
  root.dataset.panelExpanded = state.expanded ? "true" : "false";
  root.style.setProperty("--panel-width", `${state.width}px`);
  writePreference(shellPanelPreference, {
    open: state.open,
    width: state.width,
    expanded: state.expanded,
  });
}

function shellRoot(element: Element | null): HTMLElement | null {
  return element?.closest<HTMLElement>("[data-shell]") ?? null;
}

export function openWorkPanel(element: Element) {
  const root = shellRoot(element);
  if (!root) return;
  applyState(root, { ...readState(root), open: true });
  root
    .querySelector<HTMLElement>("[data-shell-panel]")
    ?.focus({ preventScroll: true });
}

/** The affordance that opens a closed panel. Lives beside the panel, not in it. */
export function PanelOpenTrigger() {
  const t = useTranslations("shell");

  return (
    <Button
      aria-label={t("panel.open")}
      data-testid="shell-panel-open"
      data-panel-trigger="closed"
      onClick={function (event) {
        openWorkPanel(event.currentTarget);
      }}
      className={cn(
        motion.iconControl,
        "absolute top-4 right-0 z-10 items-center rounded-l-lg border border-r-0 border-border bg-muted px-1.5 py-2.5 text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
      )}
    >
      <ChevronLeftIcon aria-hidden="true" className="size-4" />
    </Button>
  );
}

export function PanelControls({ state }: { state: ShellPanelState }) {
  const t = useTranslations("shell");
  const dragStart = useRef<{ x: number; width: number } | null>(null);

  const toggleExpanded = useCallback(
    function (event: React.MouseEvent<HTMLElement>) {
      const root = shellRoot(event.currentTarget);
      if (!root) return;
      const current = readState(root);
      const expanded = !current.expanded;
      applyState(root, { ...current, expanded });
      event.currentTarget.setAttribute("aria-expanded", String(expanded));
      event.currentTarget.setAttribute(
        "aria-label",
        expanded ? t("panel.restore") : t("panel.expand"),
      );
    },
    [t],
  );

  const close = useCallback(function (event: React.MouseEvent<HTMLElement>) {
    const root = shellRoot(event.currentTarget);
    if (!root) return;
    applyState(root, { ...readState(root), open: false, expanded: false });
    const url = new URL(window.location.href);
    if (url.searchParams.get("panel") === "people") {
      url.searchParams.delete("panel");
      window.history.replaceState(null, "", url);
    }
    root
      .querySelector<HTMLElement>("[data-panel-trigger]")
      ?.focus({ preventScroll: true });
  }, []);

  function handleResizeStart(event: PointerEvent<HTMLDivElement>) {
    const root = shellRoot(event.currentTarget);
    if (!root) return;
    dragStart.current = { x: event.clientX, width: readState(root).width };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleResizeMove(event: PointerEvent<HTMLDivElement>) {
    const root = shellRoot(event.currentTarget);
    const start = dragStart.current;
    if (!root || !start) return;
    const next = Math.min(
      SHELL_PANEL_MAX_WIDTH,
      Math.max(
        SHELL_PANEL_MIN_WIDTH,
        Math.round(start.width - (event.clientX - start.x)),
      ),
    );
    root.style.setProperty("--panel-width", `${next}px`);
  }

  function handleResizeEnd(event: PointerEvent<HTMLDivElement>) {
    const root = shellRoot(event.currentTarget);
    dragStart.current = null;
    if (!root) return;
    writePreference(shellPanelPreference, {
      ...readState(root),
      open: true,
    });
  }

  return (
    <>
      <span
        role="separator"
        aria-orientation="vertical"
        aria-label={t("panel.title")}
        aria-valuemin={SHELL_PANEL_MIN_WIDTH}
        aria-valuemax={SHELL_PANEL_MAX_WIDTH}
        aria-valuenow={state.width}
        tabIndex={0}
        data-panel-edge="open"
        onPointerDown={handleResizeStart}
        onPointerMove={handleResizeMove}
        onPointerUp={handleResizeEnd}
        onPointerCancel={handleResizeEnd}
        className="absolute inset-y-0 -left-1 z-10 w-2 cursor-col-resize rounded-full transition-colors hover:bg-primary/40 focus-visible:bg-primary/40 focus-visible:outline-none"
      />

      <Button
        aria-label={state.expanded ? t("panel.restore") : t("panel.expand")}
        aria-expanded={state.expanded}
        data-testid="shell-panel-expand"
        data-panel-expand="open"
        onClick={toggleExpanded}
        className={cn(
          motion.iconControl,
          "flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        )}
      >
        <Maximize2Icon
          aria-hidden="true"
          data-panel-icon="expand"
          className="size-4"
        />
        <Minimize2Icon
          aria-hidden="true"
          data-panel-icon="restore"
          className="hidden size-4"
        />
      </Button>

      <Button
        aria-label={t("panel.close")}
        data-testid="shell-panel-close"
        data-panel-close="open"
        onClick={close}
        className={cn(
          motion.iconControl,
          "flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        )}
      >
        <XIcon aria-hidden="true" className="size-4" />
      </Button>
    </>
  );
}
