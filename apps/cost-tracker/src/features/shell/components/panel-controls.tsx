"use client";

import { useTranslations } from "@greendex/i18n/client";
import { Button } from "@ui-sdk/react/button";
import {
  ChevronLeftIcon,
  Maximize2Icon,
  Minimize2Icon,
  XIcon,
} from "lucide-react";
import { useRef, type PointerEvent } from "react";

import {
  readBrowserPreference,
  writePreference,
} from "@/lib/ui-preferences/browser";
import {
  SHELL_PANEL_DEFAULT_WIDTH,
  SHELL_PANEL_MAX_WIDTH,
  SHELL_PANEL_MIN_WIDTH,
  shellPanelPreference,
  isWorkspaceDestination,
  type ShellPanelState,
  type WorkspaceDestination,
} from "@/lib/ui-preferences/definitions";
import { cn } from "@/lib/utils";

import motion from "@/ui-sdk/motion.module.css";

/**
 * The panel's controls. A client leaf, and nothing more: it never renders the
 * shell, it only writes the cookie and the state attributes the CSS reads.
 *
 * Progressively enhanced on purpose — without JavaScript the panel stays in the
 * state the server rendered from the cookie.
 */
function clampWidth(width: number) {
  return Math.min(
    SHELL_PANEL_MAX_WIDTH,
    Math.max(SHELL_PANEL_MIN_WIDTH, Math.round(width)),
  );
}

function readState(root: HTMLElement): ShellPanelState {
  const width = Number.parseFloat(
    getComputedStyle(root).getPropertyValue("--panel-width"),
  );
  return {
    open: root.dataset.panel === "open",
    width: Number.isFinite(width) ? clampWidth(width) : SHELL_PANEL_DEFAULT_WIDTH,
    expanded: root.dataset.panelExpanded === "true",
  };
}

function persistWorkspaceState(root: HTMLElement, state: ShellPanelState) {
  if (root.dataset.panelMode === "creation") return;
  const destination = root.dataset.workspaceDestination;
  if (root.dataset.shell !== "settings" && isWorkspaceDestination(destination))
    writePreference(shellPanelPreference(destination), state);
}

function applyState(root: HTMLElement, state: ShellPanelState) {
  root.dataset.panelMotion = "";
  root.dataset.panel = state.open ? "open" : "closed";
  root.dataset.panelExpanded = state.expanded ? "true" : "false";
  persistWorkspaceState(root, state);
}

function shellRoot(element: Element | null): HTMLElement | null {
  return element?.closest<HTMLElement>("[data-shell]") ?? null;
}

export function openWorkPanel(element: Element) {
  const root = shellRoot(element);
  if (!root) return;
  applyState(root, { ...readState(root), open: true });
  root
    .querySelector<HTMLElement>(":scope > [data-shell-panel]")
    ?.focus({ preventScroll: true });
}

/**
 * Opens a workspace panel preference without changing the current workspace.
 * Used when a link navigates from one destination to another and should open
 * the target destination's panel on arrival.
 */
export function openDestinationPanel(
  destination: WorkspaceDestination,
  element: Element,
) {
  const root = shellRoot(element);
  const preference = shellPanelPreference(destination);
  const state = { ...readBrowserPreference(preference), open: true };
  writePreference(preference, state);
  if (
    root?.dataset.shell === "workspace" &&
    root.dataset.workspaceDestination === destination
  ) {
    applyState(root, state);
    root
      .querySelector<HTMLElement>(":scope > [data-shell-panel]")
      ?.focus({ preventScroll: true });
  }
}

export function closeWorkPanel(element: Element) {
  const root = shellRoot(element);
  if (!root) return;
  applyState(root, { ...readState(root), open: false, expanded: false });
  const expand = root.querySelector<HTMLElement>(
    ":scope > [data-shell-panel] [data-panel-expand]",
  );
  expand?.setAttribute("aria-expanded", "false");
  if (expand?.dataset.expandLabel) {
    expand.setAttribute("aria-label", expand.dataset.expandLabel);
  }
  const url = new URL(window.location.href);
  if (["people", "claim"].includes(url.searchParams.get("panel") ?? "")) {
    url.searchParams.delete("panel");
    window.history.replaceState(null, "", url);
  }
  return root;
}

export type PanelLabelKeys = {
  close: string;
  expand: string;
  resize: string;
  restore: string;
};

const workspaceLabels: PanelLabelKeys = {
  close: "panel.close",
  expand: "panel.expand",
  resize: "panel.resize",
  restore: "panel.restore",
};

/** The affordance that opens a closed panel. Lives beside the panel, not in it. */
export function PanelOpenTrigger({
  label,
  labelKey,
  onOpen = openWorkPanel,
  disabled,
}: ({ label: string; labelKey?: never } | { label?: never; labelKey: string }) & {
  onOpen?: (trigger: HTMLElement) => void;
  disabled?: boolean;
}) {
  const t = useTranslations("shell");
  return (
    <Button
      aria-label={labelKey === undefined ? label : t(labelKey)}
      data-testid="shell-panel-open"
      data-panel-trigger="closed"
      disabled={disabled}
      onClick={(event) => onOpen(event.currentTarget)}
      className={cn(
        motion.iconControl,
        "absolute top-4 right-0 z-10 items-center rounded-l-lg border border-r-0 border-border bg-muted px-1.5 py-2.5 text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
      )}
    >
      <ChevronLeftIcon aria-hidden="true" className="size-4" />
    </Button>
  );
}

export function PanelControls({
  state,
  labels = workspaceLabels,
  context,
  onClose,
  closeDisabled,
  onClosed,
}: {
  state?: ShellPanelState;
  labels?: PanelLabelKeys;
  context?: string;
  onClose?: (trigger: HTMLElement) => void;
  closeDisabled?: boolean;
  onClosed?: () => void;
}) {
  const t = useTranslations("shell");
  const label = (key: string) =>
    context ? t("panel.contextualAction", { action: t(key), context }) : t(key);
  const dragStart = useRef<{
    x: number;
    width: number;
    pointerId: number;
    root: HTMLElement;
    destination: string | undefined;
  } | null>(null);

  function syncExpand(control: HTMLElement, expanded: boolean) {
    control.setAttribute("aria-expanded", String(expanded));
    control.setAttribute(
      "aria-label",
      expanded ? label(labels.restore) : label(labels.expand),
    );
  }

  function toggleExpanded(control: HTMLElement) {
    const root = shellRoot(control);
    if (!root) return;
    const current = readState(root);
    applyState(root, { ...current, expanded: !current.expanded });
    syncExpand(control, !current.expanded);
  }

  function close(control: HTMLElement) {
    if (onClose) return onClose(control);
    const root = closeWorkPanel(control);
    if (!root) return;
    if (onClosed) onClosed();
    else
      root
        .querySelector<HTMLElement>(":scope > [data-work] > [data-panel-trigger]")
        ?.focus({ preventScroll: true });
  }

  function setWidth(root: HTMLElement, control: HTMLElement, width: number) {
    delete root.dataset.panelMotion;
    const next = clampWidth(width);
    root.style.setProperty("--panel-width", `${next}px`);
    control.setAttribute("aria-valuenow", String(next));
  }

  function handleResizeStart(event: PointerEvent<HTMLSpanElement>) {
    const root = shellRoot(event.currentTarget);
    if (!root || dragStart.current) return;
    dragStart.current = {
      x: event.clientX,
      width: readState(root).width,
      pointerId: event.pointerId,
      root,
      destination: root.dataset.workspaceDestination,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleResizeMove(event: PointerEvent<HTMLSpanElement>) {
    const root = shellRoot(event.currentTarget);
    const start = dragStart.current;
    if (
      !root ||
      !start ||
      start.pointerId !== event.pointerId ||
      start.root !== root ||
      start.destination !== root.dataset.workspaceDestination
    )
      return;
    setWidth(root, event.currentTarget, start.width - (event.clientX - start.x));
  }

  function handleResizeEnd(event: PointerEvent<HTMLSpanElement>) {
    const root = shellRoot(event.currentTarget);
    const start = dragStart.current;
    if (!start || start.pointerId !== event.pointerId) return;
    dragStart.current = null;
    if (
      root &&
      start.root === root &&
      start.destination === root.dataset.workspaceDestination
    )
      persistWorkspaceState(root, readState(root));
  }

  return (
    <>
      <span
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- focusable window splitter
        role="separator"
        aria-orientation="vertical"
        aria-label={label(labels.resize)}
        aria-valuemin={SHELL_PANEL_MIN_WIDTH}
        aria-valuemax={SHELL_PANEL_MAX_WIDTH}
        aria-valuenow={state?.width ?? SHELL_PANEL_DEFAULT_WIDTH}
        ref={(control) => {
          const root = shellRoot(control);
          if (root && control)
            control.setAttribute("aria-valuenow", String(readState(root).width));
        }}
        tabIndex={0}
        data-panel-edge="open"
        onPointerDown={handleResizeStart}
        onPointerMove={handleResizeMove}
        onPointerUp={handleResizeEnd}
        onPointerCancel={handleResizeEnd}
        onKeyDown={(event) => {
          const root = shellRoot(event.currentTarget);
          if (!root || (event.key !== "ArrowLeft" && event.key !== "ArrowRight"))
            return;
          event.preventDefault();
          setWidth(
            root,
            event.currentTarget,
            readState(root).width + (event.key === "ArrowLeft" ? 20 : -20),
          );
          persistWorkspaceState(root, readState(root));
        }}
        className="absolute inset-y-0 -left-1 z-10 w-2 cursor-col-resize touch-none rounded-full transition-colors hover:bg-primary/40 focus-visible:bg-primary/40 focus-visible:outline-none"
      />

      <Button
        aria-label={
          state?.expanded ? label(labels.restore) : label(labels.expand)
        }
        aria-expanded={state?.expanded ?? false}
        data-expand-label={label(labels.expand)}
        data-restore-label={label(labels.restore)}
        ref={(control) => {
          const root = shellRoot(control);
          if (root && control) syncExpand(control, readState(root).expanded);
        }}
        data-testid="shell-panel-expand"
        data-panel-expand="open"
        onClick={(event) => toggleExpanded(event.currentTarget)}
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
        aria-label={label(labels.close)}
        data-testid="shell-panel-close"
        data-panel-close="open"
        disabled={closeDisabled}
        onClick={(event) => close(event.currentTarget)}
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
