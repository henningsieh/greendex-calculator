"use client";
import { useTranslations } from "@greendex/i18n/client";

import { getORPCErrorPresentation } from "@/lib/orpc/error-message";

export function useApiErrorText() {
  const t = useTranslations("apiErrors");
  return (error: unknown) => {
    const { key, text } = getORPCErrorPresentation(error);
    return t.has(key) ? t(key) : text;
  };
}
