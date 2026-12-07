import { getTranslations } from "@greendex/i18n/server";
import { FolderKanbanIcon } from "lucide-react";

export default async function ProjectsIndexPage() {
  const t = await getTranslations("projects.list");

  return (
    <div
      data-testid="projects-index"
      className="flex h-full items-center justify-center p-10"
    >
      <div className="flex max-w-sm flex-col items-center gap-3 text-center">
        <span className="flex size-12 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
          <FolderKanbanIcon aria-hidden="true" className="size-6" />
        </span>
        <p className="text-sm text-muted-foreground">{t("selectProjectHint")}</p>
      </div>
    </div>
  );
}
