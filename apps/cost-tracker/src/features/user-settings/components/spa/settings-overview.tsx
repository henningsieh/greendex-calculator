"use client";

import { useTranslations } from "@greendex/i18n/client";
import { Button } from "@ui-sdk/react/button";
import { ChevronRightIcon } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";

import {
  useConfirmation,
  type ConfirmationOptions,
} from "@/features/shell/components/confirmation-provider";
import {
  PanelControls,
  PanelOpenTrigger,
  type PanelLabelKeys,
} from "@/features/shell/components/panel-controls";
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
import {
  UnderlineTabs,
  UnderlineTabsList,
  UnderlineTabsPanel,
  UnderlineTabsTab,
} from "@/ui-sdk/underline-tabs";

const editors = ["name", "appearance", "language"] as const;
type Editor = (typeof editors)[number];

const panelLabels: PanelLabelKeys = {
  close: "panel.settingsClose",
  expand: "panel.settingsExpand",
  resize: "panel.settingsResize",
  restore: "panel.settingsRestore",
};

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
  const { currentLanguage, isPending: languagePending } =
    useSpaLanguagePreference();
  const confirm = useConfirmation();
  const draft = useNameDraft();
  const editorDisabled = theme === null || draft.pending;
  const { change: changeDraft } = draft;
  const [editor, setEditor] = useState<Editor>("name");
  const [panelOpen, setPanelOpen] = useState(false);
  const scope = useRef<HTMLDivElement>(null);
  const origin = useRef<HTMLElement | null>(null);
  const focusEditor = useRef(false);
  const panel = useRef<HTMLElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const tabs = useRef<Partial<Record<Editor, HTMLButtonElement | null>>>({});
  const returnToName = () => nameInput.current;

  // Activity can preserve the route DOM, but Settings state belongs to a visit.
  useLayoutEffect(() => {
    const area = scope.current;
    return () => {
      origin.current = null;
      focusEditor.current = false;
      area?.removeAttribute("data-panel-expanded");
      area?.style.removeProperty("--panel-width");
      changeDraft(null);
      setPanelOpen(false);
      setEditor("name");
    };
  }, [changeDraft]);

  useLayoutEffect(() => {
    if (!panelOpen) {
      origin.current?.focus({ preventScroll: true });
      origin.current = null;
    } else if (focusEditor.current) {
      focusEditor.current = false;
      (editor === "name" ? nameInput.current : panel.current)?.focus({
        preventScroll: true,
      });
    }
  }, [editor, panelOpen]);

  function canLeave(returnFocus: ConfirmationOptions["returnFocus"]) {
    if (!panelOpen || editor !== "name") return true;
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
    setPanelOpen(false);
  }

  function selectEditor(next: Editor) {
    changeDraft(null);
    setEditor(next);
  }

  function openPanel(next: Editor, trigger: HTMLElement) {
    origin.current = trigger;
    focusEditor.current = true;
    selectEditor(next);
    setPanelOpen(true);
  }

  async function openFromOverview(next: Editor, trigger: HTMLElement) {
    if (!panelOpen) {
      openPanel(next, trigger);
    } else if (next !== editor && (await canLeave(returnToName))) {
      focusEditor.current = true;
      selectEditor(next);
    }
  }

  const titles = {
    name: t("name.label"),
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
      data-panel={panelOpen ? "open" : "closed"}
      className="relative flex h-full min-w-0"
    >
      <PanelOpenTrigger
        labelKey="panel.settingsOpen"
        disabled={theme === null || (languagePending && editor === "name")}
        onOpen={(trigger) => openPanel(editor, trigger)}
      />
      <div
        data-settings-overview=""
        className="@container min-w-0 flex-1 overflow-y-auto"
      >
        <div className="mx-auto grid max-w-3xl gap-6 p-4 @sm:p-6">
          <header className="pe-8">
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
                label={titles.name}
                value={name}
                action={t("spa.editName")}
                active={panelOpen && editor === "name"}
                disabled={editorDisabled || languagePending}
                open={(next, trigger) => void openFromOverview(next, trigger)}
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
                active={panelOpen && editor === "appearance"}
                disabled={editorDisabled}
                open={(next, trigger) => void openFromOverview(next, trigger)}
              />
              <SettingsRow
                editor="language"
                label={titles.language}
                value={currentLanguage?.nativeName ?? ""}
                valueLanguage={currentLanguage?.code}
                action={titles.language}
                active={panelOpen && editor === "language"}
                disabled={editorDisabled}
                open={(next, trigger) => void openFromOverview(next, trigger)}
              />
            </dl>
          </section>
        </div>
      </div>

      {panelOpen && (
        <SidePanel
          scope="settings"
          label={t("page.title")}
          ref={panel}
          controls={
            <PanelControls
              labels={panelLabels}
              closeDisabled={draft.pending}
              onClose={() => {
                void Promise.resolve(canLeave(returnToName)).then((allowed) => {
                  if (allowed) close();
                });
              }}
            />
          }
        >
          <UnderlineTabs
            className="mx-auto max-w-3xl"
            value={editor}
            onValueChange={(value, details) => {
              const next = editors.find((item) => item === value);
              if (!next || next === editor) return;
              const allowed = canLeave(returnToName);
              if (allowed === true) {
                selectEditor(next);
              } else {
                details.cancel();
                if (allowed) {
                  void allowed.then((discard) => {
                    if (!discard) return;
                    selectEditor(next);
                    tabs.current[next]?.focus({ preventScroll: true });
                  });
                }
              }
            }}
          >
            <UnderlineTabsList
              aria-label={t("tabs.sections")}
              className="mb-4 overflow-x-auto"
            >
              {editors.map((item) => (
                <UnderlineTabsTab
                  key={item}
                  value={item}
                  data-testid={`spa-settings-tab-${item}`}
                  className="min-h-10 shrink-0 px-2! text-xs! whitespace-nowrap"
                  disabled={
                    item !== editor &&
                    (draft.pending || (languagePending && item === "name"))
                  }
                  ref={(tab) => {
                    tabs.current[item] = tab;
                  }}
                >
                  {titles[item]}
                </UnderlineTabsTab>
              ))}
            </UnderlineTabsList>
            <UnderlineTabsPanel value="name">
              <NameEditor
                draft={draft}
                cancel={close}
                inputRef={nameInput}
                readOnly={languagePending}
              />
            </UnderlineTabsPanel>
            <UnderlineTabsPanel value="appearance">
              <AppearanceEditor />
            </UnderlineTabsPanel>
            <UnderlineTabsPanel value="language">
              <LanguageEditor />
            </UnderlineTabsPanel>
          </UnderlineTabs>
        </SidePanel>
      )}
    </div>
  );
}
