import { useTranslations } from "@greendex/i18n/client";

export function useParticipationLabel(view: "participants" | "participations") {
  const t = useTranslations("shell");
  return t(
    view === "participants" ? "crumbs.participants" : "crumbs.participations",
  );
}
