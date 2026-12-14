"use client";

import { useTranslations } from "@greendex/i18n/client";
import { SettingsIcon } from "lucide-react";

import { EntityIcon } from "@/ui-sdk/entity-icon";

export function ProjectManagementLabel({ hosted }: { hosted: boolean }) {
  const t = useTranslations("projects");
  return (
    <>
      {hosted ? (
        <EntityIcon entity="partner" className="size-4 shrink-0" />
      ) : (
        <SettingsIcon aria-hidden className="size-4 shrink-0" />
      )}
      {t(hosted ? "workspace.statPartners" : "panel.manage")}
    </>
  );
}
