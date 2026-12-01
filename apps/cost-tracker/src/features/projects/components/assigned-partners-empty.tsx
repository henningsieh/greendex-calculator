"use client";

import { useTranslations } from "@greendex/i18n/client";
import { Users2Icon } from "lucide-react";
import { Suspense } from "react";

import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
} from "@/components/ui/empty";
import { PartnershipShortcutLinks } from "@/features/partnerships/components/partnership-actions";

export function AssignedPartnersEmpty({
  projectId,
  canManage,
  testId = "assigned-partnerships-empty",
}: {
  projectId: string;
  canManage: boolean;
  testId?: string;
}) {
  const t = useTranslations("projects.workspace");
  return (
    <Empty data-testid={testId} variant="outlined">
      <EmptyMedia variant="icon">
        <Users2Icon aria-hidden="true" className="size-7 text-muted-foreground" />
      </EmptyMedia>
      <EmptyHeader>
        <EmptyDescription>
          {t("noPartners")}{" "}
          {canManage ? (
            <Suspense fallback={null}>
              <span data-testid="partnership-shortcut-intro">
                {t("noPartnersActionIntro")}{" "}
              </span>
              <PartnershipShortcutLinks projectId={projectId} />
            </Suspense>
          ) : null}
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}
