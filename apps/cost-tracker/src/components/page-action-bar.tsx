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

import styles from "@/components/page-action-bar/first-paint.module.css";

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
const rowClass = "flex flex-wrap items-center gap-2";

type PageCommand = Extract<PageAction, { kind: "command" }>;
type ActionPlaceholder = Pick<
  PageCommand,
  "id" | "icon" | "primary" | "variant"
> & { label: ReactNode };

type MeasuredAction = PageAction | (ActionPlaceholder & { kind: "placeholder" });
const moreId = "page-actions-more";

function findDirectAction(container: HTMLElement, id: string) {
  for (const child of container.children) {
    if (child instanceof HTMLElement && child.dataset.testid === id) return child;
  }
  return null;
}

export function PageActionBar({ actions }: { actions: readonly PageAction[] }) {
  return <MeasuredPageActionBar actions={actions} />;
}

function MeasuredPageActionBar({
  actions,
  measureOnly = false,
}: {
  actions: readonly MeasuredAction[];
  measureOnly?: boolean;
}) {
  const t = useTranslations("shell");
  const bar = useRef<HTMLDivElement>(null);
  const actionRow = useRef<HTMLDivElement>(null);
  const measure = useRef<HTMLSpanElement>(null);
  const moreTrigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const skipMenuReturn = useRef(false);
  const resizeFocus = useRef<{ from: Element; to: string } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [visible, setVisible] = useState<number | null>(null);
  const ordered = useMemo(() => {
    const primary = actions.find(
      (action) => action.kind !== "link" && action.primary,
    );
    return primary
      ? [primary, ...actions.filter((action) => action !== primary)]
      : actions;
  }, [actions]);
  const pair = ordered.length === 2;
  const selectOnPaint = pair && visible === null;

  useLayoutEffect(() => {
    const move = resizeFocus.current;
    resizeFocus.current = null;
    const container = actionRow.current ?? bar.current;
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
      const actionsRow = actionRow.current ?? container;
      const available = container.getBoundingClientRect().width;
      if (available === 0) return;
      const naturalWidth = row.getBoundingClientRect().width;
      let count: number;
      if (pair) {
        count = naturalWidth <= available ? 2 : 1;
      } else {
        const widths = Array.from(
          row.children,
          (node) => node.getBoundingClientRect().width,
        );
        const gap =
          (naturalWidth - widths.reduce((total, width) => total + width, 0)) /
          (widths.length - 1);
        const more = widths.pop() ?? 0;
        count = visiblePageActionCount(widths, available, more, gap);
      }
      const doc = container.ownerDocument;
      const focused = doc.activeElement;
      const id =
        focused instanceof HTMLElement ? focused.dataset.testid : undefined;
      const index = ordered.findIndex((action) => action.id === id);
      if (focused && index >= count && focused.parentElement === actionsRow) {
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
            (action) => !findDirectAction(actionsRow, action.id),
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
  }, [ordered, pair]);

  if (actions.length === 0) return null;

  const directCount = Math.max(1, visible ?? ordered.length);
  const overflow = ordered.slice(selectOnPaint ? 1 : directCount);
  const initialMore = selectOnPaint ? styles.initialMore : undefined;
  const moreLabel = t("pageActions.more");
  const moreIcon = <EllipsisIcon aria-hidden="true" />;
  const variant = (action: MeasuredAction) =>
    action.kind !== "link" && action.variant
      ? action.variant
      : action === ordered[0] && action.kind !== "link" && action.primary
        ? "default"
        : "outline";
  const pending = ordered[0]?.kind === "placeholder";
  const resolveTrigger = (id: string) => () => {
    const container = actionRow.current ?? bar.current;
    return container
      ? (findDirectAction(container, id) ?? moreTrigger.current)
      : null;
  };

  const controls = (
    <>
      {ordered.slice(0, directCount).map((action, index) => {
        const initialSecondary =
          selectOnPaint && index === 1 ? styles.initialSecondary : undefined;
        return action.kind === "link" ? (
          <ButtonLink
            key={action.id}
            className={cn("max-w-full whitespace-normal", initialSecondary)}
            href={action.href}
            icon={action.icon}
            testId={action.id}
            transitionTypes={action.transitionTypes}
          >
            <span className="min-w-0 wrap-anywhere">{action.label}</span>
          </ButtonLink>
        ) : action.kind === "placeholder" ? (
          <Placeholder
            key={action.id}
            action={action}
            className={initialSecondary}
            measureOnly={measureOnly}
            variant={variant(action)}
          />
        ) : (
          <Button
            key={action.id}
            // oxlint-disable-next-line shadcn/no-restyle -- Page actions must wrap long labels at high zoom.
            className={cn(wrap, initialSecondary)}
            data-testid={action.id}
            disabled={action.disabled}
            onClick={() => action.onSelect(resolveTrigger(action.id))}
            type="button"
            variant={variant(action)}
          >
            {action.icon}
            <span className="min-w-0 wrap-anywhere">{action.label}</span>
          </Button>
        );
      })}
      {overflow.length > 0 &&
        (pending ? (
          <Placeholder
            action={{
              id: moreId,
              label: moreLabel,
              icon: moreIcon,
            }}
            className={initialMore}
            measureOnly={measureOnly}
            variant="outline"
          />
        ) : (
          <DropdownMenu
            open={menuOpen}
            onOpenChange={(open) => {
              if (open) skipMenuReturn.current = false;
              setMenuOpen(open);
            }}
          >
            <DropdownMenuTrigger
              render={
                <Button
                  ref={moreTrigger}
                  // oxlint-disable-next-line shadcn/no-restyle -- Page actions must wrap long labels at high zoom.
                  className={cn(wrap, initialMore)}
                  type="button"
                  variant="outline"
                />
              }
              data-testid={moreId}
            >
              {moreIcon}
              <span className="min-w-0 wrap-anywhere">{moreLabel}</span>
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
                ) : action.kind === "command" ? (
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
                ) : null,
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        ))}
    </>
  );

  return (
    <div
      ref={bar}
      role={pending ? undefined : "group"}
      aria-label={pending ? undefined : t("pageActions.label")}
      className={cn("relative min-w-0", pair ? styles.pair : rowClass)}
      data-testid={measureOnly ? undefined : "page-action-bar"}
    >
      {pair ? (
        <div className={styles.gate}>
          <div className={cn(rowClass, styles.row)} ref={actionRow}>
            {controls}
          </div>
        </div>
      ) : (
        controls
      )}
      {actions.length > 1 && (
        <div
          aria-hidden="true"
          className={cn(
            "invisible absolute inset-0 overflow-hidden",
            pair && styles.witness,
          )}
        >
          <span ref={measure} inert className="flex w-max items-center gap-2">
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
            {!pair && (
              <span className={buttonVariants({ variant: "outline" })}>
                {moreIcon}
                {moreLabel}
              </span>
            )}
          </span>
        </div>
      )}
    </div>
  );
}

function Placeholder({
  action,
  className,
  measureOnly,
  variant,
}: {
  action: ActionPlaceholder;
  className?: string;
  measureOnly: boolean;
  variant: NonNullable<PageCommand["variant"]>;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(buttonVariants({ variant }), wrap, className)}
      data-page-action-placeholder={measureOnly ? undefined : action.id}
    >
      <span className="invisible contents">{action.icon}</span>
      {measureOnly ? (
        <span className="min-w-0 wrap-anywhere">{action.label}</span>
      ) : (
        <InvisibleLabelSkeleton className="min-w-0 wrap-anywhere">
          {action.label}
        </InvisibleLabelSkeleton>
      )}
    </span>
  );
}

export function PageActionBarSkeleton({
  actions,
  measureOnly,
}: {
  actions: readonly ActionPlaceholder[];
  measureOnly?: boolean;
}) {
  return (
    <MeasuredPageActionBar
      actions={actions.map((action) => ({ ...action, kind: "placeholder" }))}
      measureOnly={measureOnly}
    />
  );
}
