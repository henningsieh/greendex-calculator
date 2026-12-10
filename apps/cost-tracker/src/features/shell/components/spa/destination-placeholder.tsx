import { getTranslations } from "@greendex/i18n/server";

export const BOX_CLASS = "flex h-full items-center justify-center p-10";

/**
 * A destination that is registered in the shell but not built yet. Async only
 * because it resolves its labels; the page around it stays synchronous and
 * shows the skeleton below while the copy arrives.
 */
export async function DestinationPlaceholder({ labelKey }: { labelKey: string }) {
  const t = await getTranslations("shell");
  return (
    <div className={BOX_CLASS}>
      <div className="flex max-w-sm flex-col items-center gap-2 text-center">
        <h1 className="text-base font-semibold text-foreground">{t(labelKey)}</h1>
        <p className="text-sm text-muted-foreground">{t("pending")}</p>
      </div>
    </div>
  );
}
