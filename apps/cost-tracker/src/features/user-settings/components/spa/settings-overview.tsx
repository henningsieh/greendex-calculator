"use client";

import { useTranslations } from "@greendex/i18n/client";
import { Button } from "@ui-sdk/react/button";
import { ChevronRightIcon } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";

import {
  useConfirmation,
  type ConfirmationOptions,
} from "@/features/shell/components/confirmation-provider";
import { PanelControls } from "@/features/shell/components/panel-controls";
import { SidePanel } from "@/features/shell/components/side-panel";
import { useAccountIdentity } from "@/features/shell/components/spa/account-identity";
import {
  useLanguageChangeGuard,
  useLanguagePreferenceLabels,
  useSpaLanguagePreference,
} from "@/features/shell/components/spa/language-preference";
import {
  AppearanceEditor,
  LanguageEditor,
} from "@/features/user-settings/components/spa/browser-preference-editors";
import {
  NameEditor,
  useNameDraft,
} from "@/features/user-settings/components/spa/name-editor";
import { THEMES } from "@/lib/themes";
import { useThemePreference } from "@/lib/use-theme-preference";

type Editor = "name" | "appearance" | "language";

function SettingsRow({
  editor,
  label,
  value,
  valueLanguage,
  action,
  active,
  disabled,
  open,
}: {
  editor: Editor;
  label: string;
  value: string;
  valueLanguage?: string;
  action: string;
  active: boolean;
  disabled: boolean;
  open: (editor: Editor, trigger: HTMLElement) => void;
}) {
  return (
    <div
      className="grid gap-2 border-b border-border p-3 last:border-b-0 aria-current:bg-primary/10 @md:grid-cols-[minmax(0,1fr)_auto] @md:items-center"
      aria-current={active || undefined}
    >
      <div className="min-w-0">
        <dt className="text-sm font-medium">{label}</dt>
        <dd
          className="text-sm wrap-anywhere text-muted-foreground"
          lang={valueLanguage}
          data-testid={`spa-settings-saved-${editor}`}
        >
          {value}
        </dd>
      </div>
      <dd>
        <Button
          type="button"
          className="inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-sm font-medium wrap-anywhere whitespace-normal hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
          data-testid={`spa-settings-edit-${editor}`}
          aria-expanded={active}
          disabled={disabled}
          onClick={(event) => open(editor, event.currentTarget)}
        >
          {action}
          <ChevronRightIcon aria-hidden className="size-4 shrink-0" />
        </Button>
      </dd>
    </div>
  );
}

export function SettingsOverview() {
  const t = useTranslations("settings");
  const { label: languageLabel } = useLanguagePreferenceLabels();
  const { name, email } = useAccountIdentity();
  const { theme } = useThemePreference();
  const { currentLanguage } = useSpaLanguagePreference();
  const confirm = useConfirmation();
  const draft = useNameDraft();
  const editorDisabled = theme === null || draft.pending;
  const { change: changeDraft } = draft;
  const [editor, setEditor] = useState<Editor | null>(null);
  const scope = useRef<HTMLDivElement>(null);
  const origin = useRef<HTMLElement | null>(null);
  const panel = useRef<HTMLElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);

  // Next can keep the route mounted in an Activity. Editors are per visit.
  useLayoutEffect(() => {
    const area = scope.current;
    return () => {
      origin.current = null;
      area?.removeAttribute("data-panel-expanded");
      area?.style.removeProperty("--panel-width");
      changeDraft(null);
      setEditor(null);
    };
  }, [changeDraft]);

  useLayoutEffect(() => {
    if (editor) {
      (editor === "name" ? nameInput.current : panel.current)?.focus({
        preventScroll: true,
      });
    } else {
      origin.current?.focus({ preventScroll: true });
      origin.current = null;
    }
  }, [editor]);

  function canLeave(returnFocus: ConfirmationOptions["returnFocus"]) {
    if (editor !== "name") return true;
    if (draft.pending) return false;
    if (!draft.dirty) return true;
    return confirm({
      title: t("spa.discard.title"),
      description: t("spa.discard.description"),
      confirmText: t("spa.discard.confirm"),
      cancelText: t("spa.discard.keepEditing"),
      intent: "destructive",
      returnFocus,
    });
  }

  useLanguageChangeGuard(async (returnFocus) => {
    if (!(await canLeave(returnFocus))) return false;
    if (editor === "name") changeDraft(null);
    return true;
  });

  function close() {
    changeDraft(null);
    scope.current?.removeAttribute("data-panel-expanded");
    setEditor(null);
  }

  async function open(next: Editor, trigger: HTMLElement) {
    if (next === editor) return;
    if (!(await canLeave(trigger))) return;
    changeDraft(null);
    origin.current = trigger;
    setEditor(next);
  }

  const titles = {
    name: t("spa.editName"),
    appearance: t("tabs.appearance"),
    language: languageLabel,
  };
  const themeName =
    theme === "system"
      ? t("theme.system")
      : (THEMES.find(({ value }) => value === theme)?.label ?? "");

  return (
    <div
      ref={scope}
      data-shell="settings"
      data-panel={editor ? "open" : "closed"}
      className="flex h-full min-w-0"
    >
      <div
        data-settings-overview=""
        className="@container min-w-0 flex-1 overflow-y-auto"
      >
        <div className="mx-auto grid max-w-3xl gap-6 p-4 @sm:p-6">
          <header>
            <h1 className="text-xl font-semibold">{t("page.title")}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("page.description")}
            </p>
          </header>
          <section className="grid gap-2">
            <h2 className="text-base font-semibold">{t("spa.profile")}</h2>
            <dl className="overflow-hidden rounded-xl border border-border bg-card">
              <SettingsRow
                editor="name"
                label={t("name.label")}
                value={name}
                action={titles.name}
                active={editor === "name"}
                disabled={editorDisabled}
                open={(next, trigger) => void open(next, trigger)}
              />
              <div className="p-3">
                <dt className="text-sm font-medium">{t("name.emailLabel")}</dt>
                <dd
                  className="text-sm wrap-anywhere text-muted-foreground"
                  data-testid="spa-settings-saved-email"
                >
                  {email}
                </dd>
              </div>
            </dl>
          </section>
          <section className="grid gap-2">
            <h2 className="text-base font-semibold">{t("spa.thisBrowser")}</h2>
            <dl className="overflow-hidden rounded-xl border border-border bg-card">
              <SettingsRow
                editor="appearance"
                label={titles.appearance}
                value={themeName}
                action={titles.appearance}
                active={editor === "appearance"}
                disabled={editorDisabled}
                open={(next, trigger) => void open(next, trigger)}
              />
              <SettingsRow
                editor="language"
                label={titles.language}
                value={currentLanguage?.nativeName ?? ""}
                valueLanguage={currentLanguage?.code}
                action={titles.language}
                active={editor === "language"}
                disabled={editorDisabled}
                open={(next, trigger) => void open(next, trigger)}
              />
            </dl>
          </section>
        </div>
      </div>

      {editor && (
        <SidePanel
          scope="settings"
          title={titles[editor]}
          ref={panel}
          controls={
            <PanelControls
              closeDisabled={draft.pending}
              onClose={(trigger) => {
                void Promise.resolve(canLeave(trigger)).then((allowed) => {
                  if (allowed) close();
                });
              }}
            />
          }
        >
          {editor === "name" && (
            <NameEditor draft={draft} cancel={close} inputRef={nameInput} />
          )}
          {editor === "appearance" && <AppearanceEditor />}
          {editor === "language" && <LanguageEditor />}
        </SidePanel>
      )}
    </div>
  );
}
