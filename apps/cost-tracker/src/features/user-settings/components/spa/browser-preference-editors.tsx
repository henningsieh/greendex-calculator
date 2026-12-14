"use client";

import { useTranslations } from "@greendex/i18n/client";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Radio, RadioGroup, RadioIndicator } from "@ui-sdk/react/radio";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import { CheckIcon, MonitorIcon } from "lucide-react";
import { useId } from "react";

import {
  useLanguagePreferenceLabels,
  useSpaLanguagePreference,
} from "@/features/shell/components/spa/language-preference";
import { ThemePreview } from "@/features/user-settings/components/theme-preview";
import {
  themeShortcutKey,
  useThemeShortcutPreference,
} from "@/lib/theme-shortcut";
import { THEMES } from "@/lib/themes";
import { useThemePreference } from "@/lib/use-theme-preference";

const optionClass =
  "flex min-w-0 cursor-pointer items-center justify-between gap-3 rounded-lg border border-border p-3 text-start text-sm font-medium wrap-anywhere hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none data-checked:border-primary data-checked:bg-primary/10";
const descriptionClass = "text-sm/6 text-muted-foreground";

function ChoiceIndicator() {
  return (
    <span
      aria-hidden
      className="grid size-5 shrink-0 place-items-center rounded-full border border-muted-foreground"
    >
      <RadioIndicator className="grid size-5 place-items-center rounded-full bg-primary text-primary-foreground">
        <CheckIcon className="size-3.5" />
      </RadioIndicator>
    </span>
  );
}

export function AppearanceEditor() {
  const t = useTranslations("settings.theme");
  const { theme, setTheme, systemTheme } = useThemePreference();
  const [shortcut, setShortcut] = useThemeShortcutPreference();
  const id = useId();

  return (
    <div className="@container grid max-w-3xl gap-5">
      <p className={descriptionClass} id={`${id}-theme`}>
        {t("description")}
      </p>
      <RadioGroup
        className="grid gap-2 @sm:grid-cols-2"
        aria-label={t("title")}
        aria-describedby={`${id}-theme`}
        value={theme ?? ""}
        disabled={theme === null}
        onValueChange={(choice) => {
          if (choice) setTheme(choice);
        }}
      >
        <Radio
          value="system"
          data-testid="spa-settings-theme-system"
          className={`${optionClass} @sm:col-span-2`}
          aria-labelledby={`${id}-system-label`}
          aria-describedby={`${id}-system-description`}
        >
          <MonitorIcon
            aria-hidden
            className="size-5 shrink-0 text-muted-foreground"
          />
          <span className="min-w-0 flex-1">
            <span id={`${id}-system-label`}>{t("system")}</span>
            <span
              id={`${id}-system-description`}
              className={`block ${descriptionClass}`}
            >
              {theme === "system" && systemTheme
                ? t(systemTheme === "dark" ? "systemDark" : "systemLight")
                : t("systemDescription")}
            </span>
          </span>
          <ChoiceIndicator />
        </Radio>
        {THEMES.map(({ value, label }) => (
          <Radio
            key={value}
            value={value}
            data-testid={`spa-settings-theme-${value}`}
            className={`${optionClass} flex-col items-stretch`}
            aria-labelledby={`${id}-${value}-label`}
            aria-describedby={`${id}-${value}-description`}
          >
            <ThemePreview theme={value} />
            <span className="flex items-start justify-between gap-2">
              <span className="min-w-0">
                <span id={`${id}-${value}-label`}>{label}</span>
                <span
                  id={`${id}-${value}-description`}
                  className={`block ${descriptionClass}`}
                >
                  {t(`palettes.${value}`)}
                </span>
              </span>
              <ChoiceIndicator />
            </span>
          </Radio>
        ))}
      </RadioGroup>

      <section
        className="grid gap-3 border-t border-border pt-5"
        aria-labelledby={`${id}-shortcut`}
      >
        <h3 id={`${id}-shortcut`} className="text-sm font-semibold">
          {t("shortcutTitle")}
        </h3>
        <Field className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <FieldLabel className="text-sm font-medium">
              {t("shortcutLabel")}
            </FieldLabel>
            <FieldDescription className={descriptionClass}>
              {t.rich("shortcutDescription", {
                key: themeShortcutKey.toUpperCase(),
                kbd: (chunks) => (
                  <span className="rounded-sm border border-border px-1 font-mono">
                    {chunks}
                  </span>
                ),
              })}
            </FieldDescription>
          </div>
          <Switch
            checked={shortcut ?? true}
            disabled={shortcut === undefined}
            onCheckedChange={setShortcut}
            data-testid="spa-settings-theme-shortcut"
            className="inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-border bg-muted p-0.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none data-checked:bg-primary"
          >
            <SwitchThumb className="size-4 rounded-full bg-foreground data-checked:translate-x-5 data-checked:bg-primary-foreground" />
          </Switch>
        </Field>
      </section>
    </div>
  );
}

export function LanguageEditor() {
  const { description, changing } = useLanguagePreferenceLabels();
  const { locale, languages, changeLanguage, isPending } =
    useSpaLanguagePreference();
  const id = useId();

  return (
    <div className="grid max-w-lg gap-4">
      <p id={id} className={descriptionClass}>
        {description}
      </p>
      <RadioGroup
        aria-labelledby={id}
        disabled={isPending}
        className="grid gap-2"
        value={locale}
        onValueChange={(code) => {
          if (code) void changeLanguage(code);
        }}
      >
        {languages.map(({ code, nativeName }) => (
          <Radio
            key={code}
            lang={code}
            value={code}
            data-testid={`spa-settings-language-${code}`}
            className={optionClass}
          >
            {nativeName}
            <ChoiceIndicator />
          </Radio>
        ))}
      </RadioGroup>
      <span aria-live="polite" className="sr-only">
        {isPending ? changing : ""}
      </span>
    </div>
  );
}
