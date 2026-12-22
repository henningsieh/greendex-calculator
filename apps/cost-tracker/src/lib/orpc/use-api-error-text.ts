"use client";
import { useTranslations } from "@greendex/i18n/client";
import type { z } from "zod";

import { ErrorReasonSchema } from "@/lib/orpc/error-contract";
import { getORPCErrorPresentation } from "@/lib/orpc/error-message";

export function useApiErrorText() {
  const t = useTranslations("apiErrors");
  return (error: unknown) => {
    const { key, text } = getORPCErrorPresentation(error);
    return t.has(key) ? t(key) : text;
  };
}

export function useApiReasonText() {
  const t = useTranslations("apiErrors");
  return (reason: z.infer<typeof ErrorReasonSchema>) =>
    t.has(reason) ? t(reason) : "";
}
