"use client";

import { useLocale } from "@greendex/i18n/client";
import { useRef, useTransition } from "react";

import { getLanguageOptions } from "@/lib/i18n/languages";
import { isSupportedLocale } from "@/lib/i18n/locales";
import { usePathname, useRouter } from "@/lib/i18n/routing";

const languages = getLanguageOptions();

export function useLanguagePreference() {
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const checking = useRef(false);

  async function changeLanguage(
    code: string,
    canChange?: () => boolean | Promise<boolean>,
  ) {
    if (
      code === locale ||
      isPending ||
      checking.current ||
      !isSupportedLocale(code)
    )
      return;

    const href = `${pathname}${window.location.search}${window.location.hash}`;
    checking.current = true;
    try {
      if (canChange && !(await canChange())) return;
      startTransition(() => router.replace(href, { locale: code }));
    } finally {
      checking.current = false;
    }
  }

  return {
    locale,
    currentLanguage: languages.find((language) => language.code === locale),
    languages,
    isPending,
    changeLanguage,
  };
}
