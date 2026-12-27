"use client";
import { useTranslations } from "@greendex/i18n/client";
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@ui-sdk/react/collapsible";
import { Input } from "@ui-sdk/react/input";
import { ChevronDownIcon, CopyIcon } from "lucide-react";
import { useState, type ReactNode } from "react";

import { useConfirmation } from "@/features/shell/components/confirmation-provider";
import { useNotifications } from "@/features/shell/components/notifications";
import { ErrorPresentation } from "@/lib/orpc/error-presentation";
import { ListButton, ListSearch } from "@/ui-sdk/list-controls";

import styles from "./panel-controls.module.css";

export const primary = "bg-primary text-primary-foreground hover:bg-primary/90";
export const field =
  "h-10 min-w-0 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:ring-2 focus-visible:ring-ring";

export function LoadError({
  query,
}: {
  query: { error: unknown; refetch: () => Promise<unknown> };
}) {
  const t = useTranslations("participations");
  return (
    <div role="alert" className="space-y-2 py-3 text-sm">
      <ErrorPresentation error={query.error} />
      <ListButton className="border-border" onClick={() => void query.refetch()}>
        {t("loading.retry")}
      </ListButton>
    </div>
  );
}

export function Disclosure({
  children,
  title,
  meta,
  initial = false,
  disabled,
  testId,
  resetOnClose = false,
  onOpenChange,
}: {
  children: ReactNode;
  title: ReactNode;
  meta?: ReactNode;
  initial?: boolean;
  disabled?: boolean;
  testId?: string;
  resetOnClose?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [open, setOpen] = useState(initial);
  return (
    <Collapsible
      disabled={disabled}
      defaultOpen={initial}
      onOpenChange={(next) => {
        if (resetOnClose) setOpen(next);
        onOpenChange?.(next);
      }}
      render={<section />}
      className="min-w-0 border-b border-border last:border-b-0"
    >
      <h4>
        <CollapsibleTrigger
          render={<ListButton />}
          data-testid={testId}
          className="w-full justify-start rounded-none px-0 py-3 text-start text-sm font-semibold aria-expanded:border-transparent aria-expanded:bg-transparent aria-expanded:text-foreground"
        >
          <ChevronDownIcon aria-hidden className={styles.chevron} />
          <span className="min-w-0 flex-1 wrap-anywhere">{title}</span>
          {meta}
        </CollapsibleTrigger>
      </h4>
      <CollapsiblePanel className={styles.panel}>
        <div className="space-y-3 pb-4">
          {(!resetOnClose || open) && children}
        </div>
      </CollapsiblePanel>
    </Collapsible>
  );
}

export function Search({
  label,
  value,
  onChange,
  testId = "people-search",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  testId?: string;
}) {
  const t = useTranslations("participations");
  return (
    <ListSearch
      value={value}
      onChange={onChange}
      testId={testId}
      label={label}
      clearLabel={t("surface.clearSearch")}
    />
  );
}
export function matches(search: string, ...values: (string | null)[]) {
  return values.some((value) =>
    value?.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
  );
}
export function ConfirmRemovalButton({
  testId,
  label,
  title,
  description,
  confirmText,
  onConfirm,
  pending,
}: {
  testId?: string;
  label: string;
  title: string;
  description: string;
  confirmText: string;
  onConfirm: () => void;
  pending: boolean;
}) {
  const confirm = useConfirmation();
  return (
    <ListButton
      data-testid={testId}
      aria-haspopup="dialog"
      aria-busy={pending}
      className="text-destructive aria-disabled:cursor-default aria-disabled:opacity-40"
      disabled={pending}
      focusableWhenDisabled
      onClick={(event) => {
        void confirm({
          title,
          description,
          confirmText,
          intent: "destructive",
          returnFocus: event.currentTarget,
          onConfirm,
        });
      }}
    >
      {label}
    </ListButton>
  );
}

export function ShareLink({ url, label }: { url: string; label: string }) {
  const t = useTranslations("participations");
  const notifications = useNotifications();
  return (
    <div className="space-y-2 rounded-lg bg-muted p-3">
      <p className="font-medium">{label}</p>
      <Input
        readOnly
        value={url}
        aria-label={label}
        className={field}
        onFocus={(e) => e.currentTarget.select()}
      />
      <ListButton
        className="border-border bg-card"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            notifications.show(t("surface.copied"));
          } catch {
            notifications.show({
              type: "warning",
              title: t("surface.copyManually"),
            });
          }
        }}
      >
        <CopyIcon aria-hidden />
        {t("surface.copy")}
      </ListButton>
    </div>
  );
}
