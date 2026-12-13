import { getTranslations } from "@greendex/i18n/server";

import { EmptyState } from "@/ui-sdk/empty-state";
import { EntityIcon } from "@/ui-sdk/entity-icon";

export async function NoProjectSelected() {
  const t = await getTranslations("projects.panel");
  return (
    <div data-testid="project-panel-empty" className="pt-8">
      <EmptyState
        icon={<EntityIcon entity="project" />}
        title={t("noSelectionTitle")}
        description={t("noSelectionHint")}
      />
    </div>
  );
}
