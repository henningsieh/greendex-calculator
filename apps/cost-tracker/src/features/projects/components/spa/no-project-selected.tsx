import { getTranslations } from "@greendex/i18n/server";

import { EntityIcon } from "@/ui-sdk/entity-icon";

/**
 * The side panel with no Project selected.
 *
 * Deterministic on purpose: the panel must say what it shows, never keep the
 * content of the previously open Project. The list itself lives in the middle
 * area once it exists, so this panel only explains the missing selection.
 */
export async function NoProjectSelected() {
  const t = await getTranslations("projects.panel");

  return (
    <div
      data-testid="project-panel-empty"
      className="flex flex-col gap-2 rounded-xl border border-border bg-background p-4"
    >
      <span className="flex size-8 items-center justify-center rounded-lg bg-accent text-accent-foreground">
        <EntityIcon entity="project" className="size-4" />
      </span>
      <p className="text-sm font-semibold text-foreground">
        {t("noSelectionTitle")}
      </p>
      <p className="text-sm text-muted-foreground">{t("noSelectionHint")}</p>
    </div>
  );
}

/** Same box and line heights as NoProjectSelected. */
export function NoProjectSelectedSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="flex flex-col gap-2 rounded-xl border border-border bg-background p-4"
    >
      <span className="size-8 rounded-lg bg-muted motion-safe:animate-pulse" />
      <span className="h-4 w-40 rounded-sm bg-muted motion-safe:animate-pulse" />
      <span className="h-4 w-52 rounded-sm bg-muted motion-safe:animate-pulse" />
    </div>
  );
}
