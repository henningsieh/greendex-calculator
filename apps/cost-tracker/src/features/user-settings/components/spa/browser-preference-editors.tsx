"use client";

import { useTranslations } from "@greendex/i18n/client";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Radio, RadioGroup, RadioIndicator } from "@ui-sdk/react/radio";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import { CheckIcon, MonitorIcon } from "lucide-react";
import { useId, type ReactNode } from "react";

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
import { CountryFlag } from "@/ui-sdk/country-flag";

import styles from "./preference-options.module.css";

function PreferenceOption({
  value,
  testId,
  label,
  description,
  preview,
  lang,
}: {
  value: string;
  testId: string;
  label: string;
  description?: string;
  preview?: ReactNode;
  lang?: string;
}) {
  return (
    <Field className={styles.option} lang={lang} data-preference-option="">
      <Radio value={value} data-testid={testId}>
        <RadioIndicator className={styles.mark}>
          <CheckIcon aria-hidden className="size-4" />
        </RadioIndicator>
      </Radio>
      <FieldLabel className={styles.label}>
        {preview}
        <span className="min-w-0">
          <span data-preference-label="" className="block text-sm font-medium">
            {label}
          </span>
          {description && (
            <span className="mt-1 block text-sm/5 font-normal text-muted-foreground">
              {description}
            </span>
          )}
        </span>
      </FieldLabel>
    </Field>
  );
}

export function AppearanceEditor() {
  const t = useTranslations("settings.theme");
  const { theme, setTheme, systemTheme } = useThemePreference();
  const [shortcut, setShortcut] = useThemeShortcutPreference();
  const id = useId();
  return (
    <div className="mx-auto grid w-full max-w-xl gap-5">
      <p className="text-sm/5 text-muted-foreground" id={id}>
        {t("description")}
      </p>
      <RadioGroup
        className={styles.options}
        aria-label={t("title")}
        aria-describedby={id}
        value={theme ?? ""}
        disabled={theme === null}
        onValueChange={(choice) => {
          if (choice) setTheme(choice);
        }}
      >
        <PreferenceOption
          value="system"
          testId="spa-settings-theme-system"
          label={t("system")}
          preview={
            <MonitorIcon
              aria-hidden
              className="size-5 shrink-0 text-muted-foreground"
            />
          }
          description={
            theme === "system" && systemTheme
              ? t(systemTheme === "dark" ? "systemDark" : "systemLight")
              : t("systemDescription")
          }
        />
        {THEMES.map(({ value, label }) => (
          <PreferenceOption
            key={value}
            value={value}
            label={label}
            testId={`spa-settings-theme-${value}`}
            preview={<ThemePreview theme={value} />}
            description={t(`palettes.${value}`)}
          />
        ))}
      </RadioGroup>
      <section
        className="grid gap-3 border-t border-border pt-5"
        aria-labelledby={`${id}-shortcut`}
      >
        <h3 id={`${id}-shortcut`} className="text-sm font-semibold">
          {t("shortcutTitle")}
        </h3>
        <Field className={styles.shortcut}>
          <div className="min-w-0">
            <FieldLabel className="text-sm font-medium">
              {t("shortcutLabel")}
            </FieldLabel>
            <FieldDescription className="mt-1 text-sm/5 text-muted-foreground">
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
          >
            <SwitchThumb />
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
    <div className="mx-auto grid w-full max-w-xl gap-4">
      <p id={id} className="text-sm/5 text-muted-foreground">
        {description}
      </p>
      <RadioGroup
        aria-labelledby={id}
        disabled={isPending}
        className={`${styles.options} ${styles.languages}`}
        defaultValue={locale}
        onValueChange={(code) => {
          if (code) void changeLanguage(code);
        }}
      >
        {languages.map(({ code, nativeName, countryCode }) => (
          <PreferenceOption
            key={code}
            value={code}
            lang={code}
            label={nativeName}
            preview={<CountryFlag code={countryCode} />}
            testId={`spa-settings-language-${code}`}
          />
        ))}
      </RadioGroup>
      <span aria-live="polite" className="sr-only">
        {isPending ? changing : ""}
      </span>
    </div>
  );
}
