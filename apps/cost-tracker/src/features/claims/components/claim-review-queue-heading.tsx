import { useTranslations } from "@greendex/i18n/client";

export function ClaimReviewQueueHeading() {
  const t = useTranslations("claims.queue");
  return <h2 className="py-2 text-base font-semibold">{t("sectionTitle")}</h2>;
}
