"use client";

import { useTranslations } from "@greendex/i18n/client";
import { LinkIcon, MailPlusIcon } from "lucide-react";
import type { ReactNode } from "react";

import { PageActionBarSkeleton } from "@/components/page-action-bar";

/**
 * Shared skeleton for the partnership action bar (invite + assign): the
 * same single bar the resolved `PageActionBar` renders, with both labels
 * kept invisible so the boxes match in every locale. Pages that also show
 * an always-live action (like the partners guide) pass it as a child.
 */
export function PartnershipActionsSkeleton({
  children,
}: {
  children?: ReactNode;
}) {
  const t = useTranslations("partnerships");
  return (
    <PageActionBarSkeleton
      actions={[
        {
          id: "new-setup-link",
          label: t("setup.invitePartner"),
          icon: <MailPlusIcon aria-hidden="true" />,
          variant: "default",
        },
        {
          id: "assign-organization",
          label: t("setup.assignPartner"),
          icon: <LinkIcon aria-hidden="true" />,
          variant: "outline",
        },
      ]}
    >
      {children}
    </PageActionBarSkeleton>
  );
}
