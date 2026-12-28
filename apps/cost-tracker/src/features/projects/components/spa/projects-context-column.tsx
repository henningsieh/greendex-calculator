import { getTranslations } from "@greendex/i18n/server";

import { ProjectContextList } from "@/features/projects/components/spa/project-context-list";
import { resolveSpaProjectAccess } from "@/features/projects/spa-access";
import { AsyncRegion } from "@/ui-sdk/async-region";

/**
 * Below `xl` the shortcut list has no room: it is convenience, and the middle
 * area already carries the full register. One class keeps the column
 * and its skeleton in step.
 */
export const COLUMN_CLASS =
  "hidden w-72 shrink-0 flex-col border-r border-border bg-card xl:flex";

/**
 * The Projekte destination's list as the shell's context column.
 *
 * Rendered on the server by the route's context slot, so the column survives
 * everything the middle area does — including the side panel taking its place.
 */
export async function ProjectsContextColumn() {
  const access = await resolveSpaProjectAccess();
  if (!access.hosted && !access.partner) return null;
  const t = await getTranslations("projects");

  return (
    <AsyncRegion>
      <div data-shell-region="context" className={COLUMN_CLASS}>
        <ProjectContextList scopes={access} title={t("list.label")} />
      </div>
    </AsyncRegion>
  );
}
