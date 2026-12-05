"use client";

import { useTranslations } from "@greendex/i18n/client";

import { LoadingRegion } from "@/components/loading-skeletons";

export function ProjectListResultsLoading() {
  const t = useTranslations("projects.loading");
  return <LoadingRegion label={t("list")}>{null}</LoadingRegion>;
}
