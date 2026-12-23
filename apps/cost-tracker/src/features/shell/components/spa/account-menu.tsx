"use client";

import { useTranslations } from "@greendex/i18n/client";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuItemIndicator,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  MenuTrigger,
} from "@ui-sdk/react/menu";
import {
  CheckIcon,
  ChevronRightIcon,
  GlobeIcon,
  LoaderCircleIcon,
  LogOutIcon,
  MonitorIcon,
  PaletteIcon,
} from "lucide-react";
import { useId, useRef, useState } from "react";

import { userInitials } from "@/features/authentication/user-initials";
import { useConfirmation } from "@/features/shell/components/confirmation-provider";
import { useNotifications } from "@/features/shell/components/notifications";
import { useAccountIdentity } from "@/features/shell/components/spa/account-identity";
import { useSpaLanguagePreference } from "@/features/shell/components/spa/language-preference";
import { useHydrated } from "@/hooks/use-hydrated";
import { getPathname, Link, usePathname } from "@/lib/i18n/routing";
import { orpc } from "@/lib/orpc/orpc";
import { THEMES } from "@/lib/themes";
import { useThemePreference } from "@/lib/use-theme-preference";
import { CountryFlag } from "@/ui-sdk/country-flag";
import { EntityIcon } from "@/ui-sdk/entity-icon";
import { ThemeSwatch } from "@/ui-sdk/theme-swatch";

import motion from "@/ui-sdk/motion.module.css";

const settingsHref = "/app/settings";
const avatar =
  "grid size-11 shrink-0 place-items-center rounded-full border border-transparent bg-primary/10 text-sm font-semibold text-primary";
const popup = `${motion.popup} z-50 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-lg data-[presentation=popover]:max-h-(--available-height) data-[presentation=sheet]:max-h-[calc(100dvh-1rem)] data-[presentation=sheet]:w-full data-[presentation=sheet]:max-w-none data-[presentation=sheet]:rounded-b-none`;
const item =
  "flex min-h-9 items-center gap-2 rounded-md px-2.5 py-2 text-sm leading-tight outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground data-disabled:cursor-default data-disabled:opacity-60 [&_.lucide]:size-4 [&_svg]:shrink-0";

export function SpaAccountMenu() {
  const t = useTranslations("shell");
  const { name, email } = useAccountIdentity();
  const current = usePathname() === settingsHref;
  const initials = userInitials(name);
  const identity = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const hydrated = useHydrated();
  const { theme, setTheme } = useThemePreference();
  const {
    locale,
    languages,
    changeLanguage,
    isPending: changingLanguage,
  } = useSpaLanguagePreference();
  const confirm = useConfirmation();
  const notifications = useNotifications();
  const logoutRequested = useRef(false);
  const [loggingOut, setLoggingOut] = useState(false);

  async function logout() {
    if (logoutRequested.current) return;
    logoutRequested.current = true;
    const confirmed = await confirm({
      title: t("account.logout.title"),
      description: t("account.logout.description"),
      confirmText: t("account.logout.action"),
      returnFocus: () => trigger.current,
    });
    if (!confirmed) {
      logoutRequested.current = false;
      return;
    }

    setLoggingOut(true);
    try {
      await orpc.authentication.signOut();
      // Leave the authenticated router cache behind when the session ends.
      window.location.replace(getPathname({ href: "/", locale }));
    } catch {
      notifications.show({ type: "error", title: t("account.logout.failed") });
      setLoggingOut(false);
      logoutRequested.current = false;
    }
  }

  return (
    <Menu presentation="auto">
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {loggingOut
          ? t("account.logout.pending")
          : changingLanguage
            ? t("languageSwitcher.changing")
            : ""}
      </div>
      {/* Enabled only once hydrated, when the menu handlers are attached;
          before that a press would be lost. Theme availability gates only
          the theme submenu below, not the whole account menu. */}
      <MenuTrigger
        ref={trigger}
        disabled={!hydrated}
        aria-busy={loggingOut || changingLanguage || undefined}
        aria-label={t("account.label")}
        aria-description={name.trim() || undefined}
        data-testid="spa-account-trigger"
        className={`${avatar} relative hover:bg-primary/20 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none data-open:bg-primary/20`}
      >
        <span aria-hidden="true">{initials}</span>
        {loggingOut && (
          <LoaderCircleIcon
            aria-hidden
            className="absolute -inset-e-1 -bottom-1 size-4 rounded-full bg-background motion-safe:animate-spin"
          />
        )}
      </MenuTrigger>
      <MenuContent
        side="right"
        align="end"
        sideOffset={8}
        aria-describedby={identity}
        className={`${popup} w-56`}
      >
        <div id={identity} className="flex items-center gap-2 px-2.5 py-2">
          <span aria-hidden="true" className={avatar}>
            {initials}
          </span>
          <div className="min-w-0 wrap-anywhere">
            <p data-testid="spa-account-name" className="text-sm font-semibold">
              {name}
            </p>
            <p
              data-testid="spa-account-email"
              className="text-xs text-muted-foreground"
            >
              {email}
            </p>
          </div>
        </div>
        <MenuItem
          value="settings"
          render={<Link href={settingsHref} />}
          aria-current={current ? "page" : undefined}
          data-testid="spa-account-settings"
          className={`${item} aria-[current=page]:bg-primary/10 aria-[current=page]:font-semibold`}
        >
          <EntityIcon entity="account" />
          {t("account.settings")}
        </MenuItem>
        <MenuSub>
          <MenuSubTrigger
            className={item}
            data-testid="spa-account-theme"
            disabled={theme === null}
          >
            <PaletteIcon aria-hidden />
            <span className="min-w-0 flex-1 wrap-anywhere">
              {t("themeSwitcher.label")}
            </span>
            <ChevronRightIcon aria-hidden />
          </MenuSubTrigger>
          <MenuSubContent className={`${popup} w-48`} sideOffset={4}>
            <MenuRadioGroup name="theme" value={theme} onValueChange={setTheme}>
              <MenuRadioItem
                value="system"
                closeOnSelect
                className={item}
                data-testid="spa-account-theme-system"
              >
                <MonitorIcon aria-hidden />
                <span className="min-w-0 flex-1 wrap-anywhere">
                  {t("themeSwitcher.followDevice")}
                </span>
                <MenuItemIndicator className="static shrink-0 text-primary">
                  <CheckIcon aria-hidden />
                </MenuItemIndicator>
              </MenuRadioItem>
              {THEMES.map(({ value, label }) => (
                <MenuRadioItem
                  key={value}
                  value={value}
                  closeOnSelect
                  className={item}
                  data-testid={`spa-account-theme-${value}`}
                >
                  <ThemeSwatch value={value} />
                  <span className="min-w-0 flex-1 wrap-anywhere">{label}</span>
                  <MenuItemIndicator className="static shrink-0 text-primary">
                    <CheckIcon aria-hidden />
                  </MenuItemIndicator>
                </MenuRadioItem>
              ))}
            </MenuRadioGroup>
          </MenuSubContent>
        </MenuSub>
        <MenuSub>
          <MenuSubTrigger
            className={item}
            data-testid="spa-account-language"
            disabled={changingLanguage}
          >
            <GlobeIcon aria-hidden />
            <span className="min-w-0 flex-1 wrap-anywhere">
              {t("languageSwitcher.label")}
            </span>
            <ChevronRightIcon aria-hidden />
          </MenuSubTrigger>
          <MenuSubContent className={`${popup} w-48`} sideOffset={4}>
            <MenuRadioGroup
              name="language"
              value={locale}
              onValueChange={(code) =>
                void changeLanguage(code, () => trigger.current)
              }
            >
              {languages.map(({ code, nativeName, countryCode }) => (
                <MenuRadioItem
                  key={code}
                  value={code}
                  closeOnSelect
                  className={item}
                  data-testid={`spa-account-language-${code}`}
                  lang={code}
                >
                  <CountryFlag code={countryCode} />
                  <span className="min-w-0 flex-1 wrap-anywhere">
                    {nativeName}
                  </span>
                  <MenuItemIndicator className="static shrink-0 text-primary">
                    <CheckIcon aria-hidden />
                  </MenuItemIndicator>
                </MenuRadioItem>
              ))}
            </MenuRadioGroup>
          </MenuSubContent>
        </MenuSub>
        <MenuSeparator className="my-1 h-px bg-border" />
        <MenuItem
          value="logout"
          className={item}
          data-testid="spa-account-logout"
          aria-haspopup="dialog"
          disabled={loggingOut}
          onSelect={() => void logout()}
        >
          <LogOutIcon aria-hidden />
          {t(loggingOut ? "account.logout.pending" : "account.logout.action")}
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
