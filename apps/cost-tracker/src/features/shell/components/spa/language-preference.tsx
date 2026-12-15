"use client";

import { useTranslations } from "@greendex/i18n/client";
import {
  createContext,
  use,
  useCallback,
  useLayoutEffect,
  useRef,
  type ReactNode,
} from "react";

import type { ConfirmationOptions } from "@/features/shell/components/confirmation-provider";
import { useLanguagePreference } from "@/lib/i18n/use-language-preference";

type LanguageChangeFocus = ConfirmationOptions["returnFocus"];
type LanguageChangeGuard = (
  returnFocus: LanguageChangeFocus,
) => boolean | Promise<boolean>;

interface SpaLanguagePreference extends Omit<
  ReturnType<typeof useLanguagePreference>,
  "changeLanguage"
> {
  changeLanguage: (
    code: string,
    returnFocus?: LanguageChangeFocus,
  ) => Promise<void>;
  registerGuard: (check: LanguageChangeGuard) => () => void;
}

const SpaLanguage = createContext<SpaLanguagePreference | null>(null);

export function SpaLanguagePreferenceProvider({
  children,
}: {
  children: ReactNode;
}) {
  const preference = useLanguagePreference();
  const guard = useRef<LanguageChangeGuard | null>(null);
  const registerGuard = useCallback((check: LanguageChangeGuard) => {
    guard.current = check;
    return () => {
      if (guard.current === check) guard.current = null;
    };
  }, []);

  function changeLanguage(code: string, returnFocus?: LanguageChangeFocus) {
    const check = guard.current;
    return preference.changeLanguage(
      code,
      check ? () => check(returnFocus) : undefined,
    );
  }

  return (
    <SpaLanguage value={{ ...preference, changeLanguage, registerGuard }}>
      {children}
    </SpaLanguage>
  );
}

function useSpaLanguage() {
  const preference = use(SpaLanguage);
  if (!preference) throw new Error("Missing SPA language preference");
  return preference;
}

export function useSpaLanguagePreference() {
  const { locale, currentLanguage, languages, isPending, changeLanguage } =
    useSpaLanguage();
  return { locale, currentLanguage, languages, isPending, changeLanguage };
}

/** The active editor can veto a different locale from either entry point. */
export function useLanguageChangeGuard(check: LanguageChangeGuard) {
  const { registerGuard } = useSpaLanguage();
  useLayoutEffect(() => registerGuard(check), [registerGuard, check]);
}

export function useLanguagePreferenceLabels() {
  const t = useTranslations("shell.languageSwitcher");
  return {
    label: t("label"),
    description: t("description"),
    changing: t("changing"),
  };
}
