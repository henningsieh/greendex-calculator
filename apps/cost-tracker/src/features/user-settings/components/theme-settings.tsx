"use client";

import { useTranslations } from "@greendex/i18n/client";
import { MonitorIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { useId, useSyncExternalStore } from "react";

import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
} from "@/components/ui/field";
import { Kbd } from "@/components/ui/kbd";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import {
  themeShortcutKey,
  useThemeShortcutPreference,
} from "@/lib/theme-shortcut";
import { THEMES, isThemeValue, type ThemeValue } from "@/lib/themes";

const subscribeToHydration = () => () => undefined;

function themeChoice(theme: string | undefined) {
  if (theme === "light") return "theme-erasmus-light";
  if (theme === "dark") return "theme-erasmus-dark";
  return isThemeValue(theme) ? theme : "system";
}

function ThemePreview({ theme }: { theme: ThemeValue }) {
  return (
    <span className={theme} aria-hidden="true" data-theme-preview={theme}>
      <span className="grid h-14 grid-cols-[1fr_2fr] overflow-hidden rounded-lg border border-border bg-background @sm:h-24">
        <span className="flex flex-col gap-1 border-e border-sidebar-border bg-sidebar p-1.5 @sm:gap-1.5 @sm:p-3">
          <span className="mb-1 h-1 w-2/3 rounded-sm bg-brand @sm:h-1.5" />
          <span className="h-1.5 rounded-sm bg-sidebar-accent @sm:h-3" />
          <span className="h-0.5 w-3/4 rounded-sm bg-muted-foreground/45 @sm:h-1" />
          <span className="h-0.5 w-1/2 rounded-sm bg-muted-foreground/35 @sm:h-1" />
        </span>
        <span className="flex min-w-0 flex-col gap-1.5 p-1.5 @sm:gap-2 @sm:p-3">
          <span className="flex items-center justify-between gap-1">
            <span className="h-0.5 w-1/3 rounded-sm bg-foreground/70 @sm:h-1.5" />
            <span className="h-1.5 w-2.5 rounded-sm bg-primary @sm:h-3 @sm:w-8" />
          </span>
          <span className="grid flex-1 grid-rows-3 overflow-hidden rounded-sm border border-border bg-card">
            <span className="bg-muted" />
            <span className="flex items-center border-t border-border px-1 @sm:px-2">
              <span className="h-0.5 w-2/3 rounded-sm bg-muted-foreground/45 @sm:h-1" />
            </span>
            <span className="flex items-center border-t border-border px-1 @sm:px-2">
              <span className="h-0.5 w-1/2 rounded-sm bg-muted-foreground/45 @sm:h-1" />
            </span>
          </span>
        </span>
      </span>
    </span>
  );
}

export function ThemeSettings() {
  const t = useTranslations("settings.theme");
  const mounted = useSyncExternalStore(
    subscribeToHydration,
    () => true,
    () => false,
  );
  const { setTheme, theme, systemTheme } = useTheme();
  const [shortcutEnabled, setShortcutEnabled] = useThemeShortcutPreference();
  const id = useId();
  const selectedTheme = mounted ? themeChoice(theme) : "";

  return (
    <div className="@container flex max-w-3xl min-w-0 flex-col gap-8">
      <section aria-labelledby={`${id}-theme`} className="grid gap-4">
        <div className="grid gap-1">
          <h3 id={`${id}-theme`} className="text-base font-semibold">
            {t("title")}
          </h3>
          <p className="text-sm/6 text-muted-foreground">{t("description")}</p>
        </div>
        <RadioGroup
          aria-labelledby={`${id}-theme`}
          className="@sm:grid-cols-2"
          disabled={!mounted}
          value={selectedTheme}
          onValueChange={(value) => {
            if (value === "system" || isThemeValue(value)) setTheme(value);
          }}
        >
          <FieldLabel htmlFor={`${id}-system`} className="@sm:col-span-2">
            <Field orientation="horizontal">
              <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                <MonitorIcon aria-hidden="true" className="size-4" />
              </div>
              <FieldContent className="min-w-0">
                <span id={`${id}-system-label`}>{t("system")}</span>
                <FieldDescription id={`${id}-system-description`}>
                  {selectedTheme === "system" && systemTheme
                    ? t(systemTheme === "dark" ? "systemDark" : "systemLight")
                    : t("systemDescription")}
                </FieldDescription>
              </FieldContent>
              <RadioGroupItem
                aria-describedby={`${id}-system-description`}
                aria-labelledby={`${id}-system-label`}
                data-testid="theme-choice-system"
                id={`${id}-system`}
                value="system"
              />
            </Field>
          </FieldLabel>
          {THEMES.map(({ value, label }) => (
            <FieldLabel
              key={value}
              htmlFor={`${id}-${value}`}
              className="min-w-0"
            >
              <Field className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-center @sm:grid-cols-1 @sm:items-start">
                <ThemePreview theme={value} />
                <div className="flex min-w-0 items-start gap-3">
                  <FieldContent className="min-w-0">
                    <span id={`${id}-${value}-label`}>{label}</span>
                    <FieldDescription id={`${id}-${value}-description`}>
                      {t(`palettes.${value}`)}
                    </FieldDescription>
                  </FieldContent>
                  <RadioGroupItem
                    aria-describedby={`${id}-${value}-description`}
                    aria-labelledby={`${id}-${value}-label`}
                    data-testid={`theme-choice-${value}`}
                    id={`${id}-${value}`}
                    value={value}
                  />
                </div>
              </Field>
            </FieldLabel>
          ))}
        </RadioGroup>
      </section>

      <section
        aria-labelledby={`${id}-shortcut-title`}
        className="grid gap-4 border-t pt-6"
      >
        <h3 id={`${id}-shortcut-title`} className="text-base font-semibold">
          {t("shortcutTitle")}
        </h3>
        <Field orientation="horizontal">
          <FieldContent className="min-w-0">
            <FieldLabel htmlFor={`${id}-shortcut`}>
              {t("shortcutLabel")}
            </FieldLabel>
            <FieldDescription id={`${id}-shortcut-description`}>
              {t.rich("shortcutDescription", {
                key: themeShortcutKey.toUpperCase(),
                kbd: (chunks) => <Kbd>{chunks}</Kbd>,
              })}
            </FieldDescription>
          </FieldContent>
          <Switch
            aria-describedby={`${id}-shortcut-description`}
            checked={shortcutEnabled ?? true}
            data-testid="theme-shortcut"
            disabled={shortcutEnabled === undefined}
            id={`${id}-shortcut`}
            onCheckedChange={setShortcutEnabled}
          />
        </Field>
      </section>
    </div>
  );
}
