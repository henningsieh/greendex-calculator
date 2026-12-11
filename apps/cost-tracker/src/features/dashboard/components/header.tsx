import { getTranslations } from "@greendex/i18n/server";

export async function Header() {
  const t = await getTranslations("projects.dashboard");
  return (
    <header className="flex min-h-24 flex-col gap-2">
      <p className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">
        {t("eyebrow")}
      </p>
      <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
        {t("title")}
      </h1>
      <p className="max-w-4xl text-sm/6 text-muted-foreground">
        {t("description")}
      </p>
    </header>
  );
}
