import { getTranslations } from "@greendex/i18n/server";

import { DestinationPlaceholder } from "@/features/shell/components/destination-placeholder";

export default async function SpaSettingsPage() {
  const t = await getTranslations("shell");
  return <DestinationPlaceholder title={t("account.settings")} />;
}
