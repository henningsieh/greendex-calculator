import { getTranslations } from "@greendex/i18n/server";

import { Link } from "@/lib/i18n/routing";
import { EmptyState } from "@/ui-sdk/empty-state";
import { EntityIcon } from "@/ui-sdk/entity-icon";

export async function ParticipationPlaceholder({
  view,
}: {
  view: "participants" | "participations";
}) {
  const t = await getTranslations("projects");
  return (
    <EmptyState
      title={t(`panel.${view}`)}
      description={t("panel.pending")}
      icon={<EntityIcon entity="participants" />}
    >
      <Link
        className="mt-2 text-sm font-medium text-primary underline-offset-4"
        href="/app/projects"
      >
        {t("page.title")}
      </Link>
    </EmptyState>
  );
}
