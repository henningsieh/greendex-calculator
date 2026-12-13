"use client";
import { useTranslations } from "@greendex/i18n/client";
import { Input } from "@ui-sdk/react/input";
import { ChevronDownIcon, CopyIcon } from "lucide-react";
import { useState, type ReactNode } from "react";

import { useNotifications } from "@/features/shell/components/notifications";
import { useApiErrorText } from "@/lib/orpc/use-api-error-text";
import { ListButton, ListSearch } from "@/ui-sdk/list-controls";

export const primary = "bg-primary text-primary-foreground hover:bg-primary/90";
export const field =
  "h-10 min-w-0 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:ring-2 focus-visible:ring-ring";

export function LoadError({
  query,
}: {
  query: { error: unknown; refetch: () => Promise<unknown> };
}) {
  const t = useTranslations("participations");
  const errorText = useApiErrorText();
  return (
    <div role="alert" className="space-y-2 py-3 text-sm">
      <p>{errorText(query.error)}</p>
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
  testId,
}: {
  children: ReactNode;
  title: ReactNode;
  meta?: ReactNode;
  initial?: boolean;
  testId?: string;
}) {
  const [open, setOpen] = useState(initial);
  return (
    <section className="min-w-0 border-b border-border last:border-b-0">
      <h4>
        <ListButton
          data-testid={testId}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="w-full justify-start rounded-none px-0 py-3 text-start text-sm font-semibold aria-expanded:border-transparent aria-expanded:bg-transparent aria-expanded:text-foreground"
        >
          <ChevronDownIcon aria-hidden className={open ? "" : "-rotate-90"} />
          <span className="min-w-0 flex-1 wrap-anywhere">{title}</span>
          {meta}
        </ListButton>
      </h4>
      {open && <div className="space-y-3 pb-4">{children}</div>}
    </section>
  );
}

export function Search({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const t = useTranslations("participations");
  return (
    <ListSearch
      value={value}
      onChange={onChange}
      testId="people-search"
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
export function Confirm({
  label,
  description,
  onConfirm,
  pending,
}: {
  label: string;
  description: string;
  onConfirm: () => void;
  pending: boolean;
}) {
  const [confirm, setConfirm] = useState(false);
  const t = useTranslations("participations");
  return confirm ? (
    <div className="space-y-2 rounded-lg bg-muted p-3">
      <p>{description}</p>
      <div className="flex flex-wrap gap-1">
        <ListButton disabled={pending} onClick={() => setConfirm(false)}>
          {t("surface.cancel")}
        </ListButton>
        <ListButton
          disabled={pending}
          className="text-destructive"
          onClick={() => {
            setConfirm(false);
            onConfirm();
          }}
        >
          {label}
        </ListButton>
      </div>
    </div>
  ) : (
    <ListButton
      className="text-destructive"
      disabled={pending}
      onClick={() => setConfirm(true)}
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
