import { useTranslations } from "@greendex/i18n/client";

/** No scope selection: the panel says so instead of rendering an empty box. */
export function EmptyWorkspacePanel() {
  const t = useTranslations("shell");

  return (
    <p
      data-testid="workspace-panel-empty"
      className="text-sm text-muted-foreground"
    >
      {t("panel.empty")}
    </p>
  );
}
