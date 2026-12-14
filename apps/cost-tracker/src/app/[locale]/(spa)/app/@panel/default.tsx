import { getTranslations } from "@greendex/i18n/server";

/** No scope selection: the panel says so instead of rendering an empty box. */
export default async function EmptyPanel() {
  const t = await getTranslations("shell");

  return (
    <p
      data-testid="workspace-panel-empty"
      className="text-sm text-muted-foreground"
    >
      {t("panel.empty")}
    </p>
  );
}
