"use client";

import { useTranslations } from "@greendex/i18n/client";
import { EllipsisIcon } from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";

import { ButtonLink, buttonLinkClassName } from "@/components/button-link";
import { InvisibleLabelSkeleton } from "@/components/invisible-label-skeleton";
import type { PageAction } from "@/components/page-action-bar/types";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Link } from "@/lib/i18n/routing";
import { cn } from "@/lib/utils";

export function visiblePageActionCount(
  widths: readonly number[],
  available: number,
  more: number,
  gap: number,
) {
  if (widths.length < 2) return widths.length;
  const total = widths.reduce((sum, width) => sum + width, 0);
  if (total + (widths.length - 1) * gap <= available) return widths.length;

  let occupied = more;
  let visible = 0;
  for (const width of widths) {
    occupied += gap + width;
    if (occupied > available) break;
    visible++;
  }
  return Math.max(1, visible);
}

const wrap = "h-auto min-h-10 max-w-full whitespace-normal text-start";

function findDirectAction(container: HTMLElement, id: string) {
  for (const child of container.children) {
    if (child instanceof HTMLElement && child.dataset.testid === id) return child;
  }
  return null;
}

export function PageActionBar({ actions }: { actions: readonly PageAction[] }) {
  const t = useTranslations("shell");
  const bar = useRef<HTMLDivElement>(null);
  const measure = useRef<HTMLDivElement>(null);
  const moreTrigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const skipMenuReturn = useRef(false);
  const resizeFocus = useRef<{ from: Element; to: string } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [visible, setVisible] = useState(actions.length);
  const ordered = useMemo(() => {
    const primary = actions.find(
      (action) => action.kind === "command" && action.primary,
    );
    return primary
      ? [primary, ...actions.filter((action) => action !== primary)]
      : actions;
  }, [actions]);
  const moreId = "page-actions-more";

  useLayoutEffect(() => {
    const move = resizeFocus.current;
    resizeFocus.current = null;
    const container = bar.current;
    if (!move || !container) return;
    const doc = container.ownerDocument;
    if (doc.activeElement === doc.body || doc.activeElement === move.from) {
      findDirectAction(container, move.to)?.focus({ preventScroll: true });
    }
  }, [visible]);

  useLayoutEffect(() => {
    const container = bar.current;
    const row = measure.current;
    if (!container || !row) return;
    function update() {
      if (!container || !row || !row.lastElementChild) return;
      const available = container.getBoundingClientRect().width;
      if (available === 0) return;
      const widths = Array.from(
        row.children,
        (node) => node.getBoundingClientRect().width,
      );
      const gap =
        (row.getBoundingClientRect().width -
          widths.reduce((total, width) => total + width, 0)) /
        (widths.length - 1);
      const more = widths.pop() ?? 0;
      const count = visiblePageActionCount(widths, available, more, gap);
      const doc = container.ownerDocument;
      const focused = doc.activeElement;
      const id =
        focused instanceof HTMLElement ? focused.dataset.testid : undefined;
      const index = ordered.findIndex((action) => action.id === id);
      if (focused && index >= count && focused.parentElement === container) {
        resizeFocus.current = { from: focused, to: moreId };
      } else if (
        focused &&
        menu.current?.contains(focused) &&
        index >= 0 &&
        index < count
      ) {
        resizeFocus.current = { from: focused, to: ordered[index].id };
        skipMenuReturn.current = true;
        setMenuOpen(false);
      } else if (focused && count === ordered.length) {
        if (focused === moreTrigger.current || menu.current?.contains(focused)) {
          const promoted = ordered.find(
            (action) => !findDirectAction(container, action.id),
          );
          if (promoted) resizeFocus.current = { from: focused, to: promoted.id };
        }
        skipMenuReturn.current = true;
        setMenuOpen(false);
      }
      setVisible(count);
    }
    update();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    observer.observe(container);
    observer.observe(row);
    for (const child of row.children) observer.observe(child);
    return () => observer.disconnect();
  }, [ordered]);

  if (actions.length === 0) return null;

  const overflow = ordered.slice(Math.max(1, visible));
  const moreLabel = (
    <>
      <EllipsisIcon aria-hidden="true" />
      {t("pageActions.more")}
    </>
  );
  const variant = (action: PageAction) =>
    action.kind === "command" && action.variant
      ? action.variant
      : action === ordered[0] && action.kind === "command" && action.primary
        ? "default"
        : "outline";
  const align = (action: PageAction) =>
    action.kind === "command" && action.align === "end" ? "ml-auto" : undefined;
  const resolveTrigger = (id: string) => () => {
    const container = bar.current;
    return container
      ? (findDirectAction(container, id) ?? moreTrigger.current)
      : null;
  };

  return (
    <div
      ref={bar}
      role="group"
      aria-label={t("pageActions.label")}
      className="relative flex min-w-0 flex-wrap items-center gap-2"
      data-testid="page-action-bar"
    >
      {ordered.slice(0, Math.max(1, visible)).map((action) =>
        action.kind === "link" ? (
          <ButtonLink
            key={action.id}
            className="max-w-full whitespace-normal"
            href={action.href}
            icon={action.icon}
            testId={action.id}
            transitionTypes={action.transitionTypes}
          >
            <span className="min-w-0 wrap-anywhere">{action.label}</span>
          </ButtonLink>
        ) : (
          <Button
            key={action.id}
            // oxlint-disable-next-line shadcn/no-restyle -- Page actions must wrap long labels at high zoom.
            className={cn(wrap, align(action))}
            data-testid={action.id}
            disabled={action.disabled}
            onClick={() => action.onSelect(resolveTrigger(action.id))}
            type="button"
            variant={variant(action)}
          >
            {action.icon}
            <span className="min-w-0 wrap-anywhere">{action.label}</span>
          </Button>
        ),
      )}
      {overflow.length > 0 && (
        <DropdownMenu
          open={menuOpen}
          onOpenChange={(open) => {
            if (open) skipMenuReturn.current = false;
            setMenuOpen(open);
          }}
        >
          <DropdownMenuTrigger
            render={<Button ref={moreTrigger} type="button" variant="outline" />}
            data-testid={moreId}
          >
            {moreLabel}
          </DropdownMenuTrigger>
          <DropdownMenuContent
            ref={menu}
            className="w-max max-w-(--available-width) min-w-0"
            finalFocus={() => !skipMenuReturn.current}
          >
            {overflow.map((action) =>
              action.kind === "link" ? (
                <DropdownMenuItem
                  key={action.id}
                  data-testid={action.id}
                  nativeButton={false}
                  render={
                    <Link
                      href={action.href}
                      transitionTypes={action.transitionTypes}
                    />
                  }
                >
                  {action.icon}
                  <span className="min-w-0 wrap-anywhere">{action.label}</span>
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem
                  key={action.id}
                  data-testid={action.id}
                  disabled={action.disabled}
                  onClick={() => {
                    skipMenuReturn.current = true;
                    action.onSelect(resolveTrigger(action.id));
                  }}
                >
                  {action.icon}
                  <span className="min-w-0 wrap-anywhere">{action.label}</span>
                </DropdownMenuItem>
              ),
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {actions.length > 1 && (
        <div
          aria-hidden="true"
          className="invisible absolute inset-0 overflow-hidden"
        >
          <div ref={measure} className="flex w-max items-center gap-2">
            {ordered.map((action) => (
              <span
                key={action.id}
                className={
                  action.kind === "link"
                    ? buttonLinkClassName("default")
                    : buttonVariants({ variant: variant(action) })
                }
              >
                {action.icon}
                {action.label}
                {action.kind === "link" && <span className="size-3.5 shrink-0" />}
              </span>
            ))}
            <span className={buttonVariants({ variant: "outline" })}>
              {moreLabel}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Loading twin of `PageActionBar`: the same single flex bar (`flex
 * flex-wrap items-center gap-2`) with disabled buttons that keep their real
 * icon + label rendered invisible and a skeleton bar painted over it, so
 * every page that defers its header actions reserves the exact same boxes
 * the resolved bar will take. Optional `children` (e.g. a guide trigger
 * that never suspends) render after the sketched buttons in the same bar.
 */
export function PageActionBarSkeleton({
  actions,
  children,
}: {
  actions: readonly {
    id: string;
    label: ReactNode;
    icon?: ReactNode;
    variant: "default" | "outline" | "ghost";
    align?: "start" | "end";
  }[];
  children?: ReactNode;
}) {
  return (
    <div
      aria-hidden="true"
      className="relative flex min-w-0 flex-wrap items-center gap-2"
    >
      {actions.map((action) => (
        <Button
          key={action.id}
          // oxlint-disable-next-line shadcn/no-restyle -- Page actions must wrap long labels at high zoom.
          className={cn(wrap, action.align === "end" && "ml-auto")}
          disabled
          type="button"
          variant={action.variant}
        >
          <InvisibleLabelSkeleton className="inline-flex items-center gap-1.5">
            {action.icon}
            <span className="min-w-0 wrap-anywhere">{action.label}</span>
          </InvisibleLabelSkeleton>
        </Button>
      ))}
      {children}
    </div>
  );
}
