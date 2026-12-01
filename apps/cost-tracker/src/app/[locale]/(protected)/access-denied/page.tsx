"use client";

import { useTranslations } from "@greendex/i18n/client";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export default function AccessDenied() {
  const t = useTranslations("shell.forbidden");

  return (
    <Alert variant="destructive" aria-labelledby="forbidden-title">
      <AlertTitle id="forbidden-title">{t("title")}</AlertTitle>
      <AlertDescription>{t("description")}</AlertDescription>
    </Alert>
  );
}
