import { getTranslations } from "@greendex/i18n/server";

import { ProjectContextList } from "@/features/projects/components/spa/project-context-list";

/**
 * The Projekte destination: its list on the left, the selected Project on the
 * right. A layout, not a page, so choosing another Project never remounts the
 * list or loses its filter state.
 */
export default async function ProjectsLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const t = await getTranslations("projects");

  return (
    <div className="flex h-full min-h-0">
      <div
        data-shell-region="context"
        className="flex w-72 shrink-0 flex-col border-r border-border bg-muted"
      >
        <ProjectContextList title={t("list.label")} />
      </div>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
