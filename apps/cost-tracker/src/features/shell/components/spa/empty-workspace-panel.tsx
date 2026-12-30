import { useTranslations } from "@greendex/i18n/client";

/** No scope selection: the panel says so instead of rendering an empty box. */
export function EmptyWorkspacePanel({
  testId = "workspace-panel-empty",
}: {
  testId?: string;
}) {
  const t = useTranslations("shell");

  return (
    <p className="text-sm text-muted-foreground" data-testid={testId}>
      {t("panel.empty")}
    </p>
  );
}
