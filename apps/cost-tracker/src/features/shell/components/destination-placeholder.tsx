import { getTranslations } from "@greendex/i18n/server";

/** A destination that is registered in the shell but not built yet. */
export async function DestinationPlaceholder({ title }: { title: string }) {
  const t = await getTranslations("shell");
  return (
    <div className="flex h-full items-center justify-center p-10">
      <div className="flex max-w-sm flex-col items-center gap-2 text-center">
        <h1 className="text-base font-semibold text-foreground">{title}</h1>
        <p className="text-sm text-muted-foreground">{t("pending")}</p>
      </div>
    </div>
  );
}
