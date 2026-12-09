import { getTranslations } from "@greendex/i18n/server";
import { FolderKanbanIcon } from "lucide-react";

const BOX_CLASS = "flex h-full items-center justify-center p-10";

/** The Projekte destination with nothing selected. */
export async function ProjectsIndex() {
  const t = await getTranslations("projects.list");

  return (
    <div data-testid="projects-index" className={BOX_CLASS}>
      <div className="flex max-w-sm flex-col items-center gap-3 text-center">
        <span className="flex size-12 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
          <FolderKanbanIcon aria-hidden="true" className="size-6" />
        </span>
        <p className="text-sm text-muted-foreground">{t("selectProjectHint")}</p>
      </div>
    </div>
  );
}

/** Same box, icon tile and line height as ProjectsIndex. */
export function ProjectsIndexSkeleton() {
  return (
    <div aria-hidden="true" className={BOX_CLASS}>
      <div className="flex max-w-sm flex-col items-center gap-3">
        <span className="size-12 rounded-2xl bg-muted motion-safe:animate-pulse" />
        <span className="h-4 w-52 rounded-sm bg-muted motion-safe:animate-pulse" />
      </div>
    </div>
  );
}
