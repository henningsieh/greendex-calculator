import { getTranslations } from "@greendex/i18n/server";

import { ProtectedPageLayout } from "@/components/protected-page-layout";

export default async function PartnershipDetailPage() {
  const t = await getTranslations("partnerships.detail");
  return (
    <ProtectedPageLayout
      header={{
        page: "partnership",
        title: t("title"),
        description: t("description"),
      }}
    />
  );
}
