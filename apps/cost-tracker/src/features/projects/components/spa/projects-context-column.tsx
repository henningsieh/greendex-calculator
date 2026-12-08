import { getTranslations } from "@greendex/i18n/server";

import { ProjectContextList } from "@/features/projects/components/spa/project-context-list";

/**
 * The Projekte destination's list as the shell's context column.
 *
 * Rendered on the server by the route's context slot, so the column survives
 * everything the middle area does — including the side panel taking its place.
 */
export async function ProjectsContextColumn() {
  const t = await getTranslations("projects");

  return (
    <div
      data-shell-region="context"
      className="flex w-72 shrink-0 flex-col border-r border-border bg-muted"
    >
      <ProjectContextList title={t("list.label")} />
    </div>
  );
}
