"use client";

import { useTranslations } from "@greendex/i18n/client";
import { LinkIcon, MailPlusIcon } from "lucide-react";

import { PageActionBarSkeleton } from "@/components/page-action-bar";

export function PartnershipActionsSkeleton({
  measureOnly,
}: { measureOnly?: boolean } = {}) {
  const t = useTranslations("partnerships");
  return (
    <PageActionBarSkeleton
      measureOnly={measureOnly}
      actions={[
        {
          id: "new-setup-link",
          label: t("setup.invitePartner"),
          icon: <MailPlusIcon aria-hidden="true" />,
          primary: true,
        },
        {
          id: "assign-organization",
          label: t("setup.assignPartner"),
          icon: <LinkIcon aria-hidden="true" />,
          variant: "outline",
        },
      ]}
    />
  );
}
