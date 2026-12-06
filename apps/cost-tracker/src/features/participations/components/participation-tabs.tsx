import { useTranslations } from "@greendex/i18n/client";
import { cn } from "cn";
import type { ComponentProps } from "react";

import { InvisibleLabelSkeleton } from "@/components/invisible-label-skeleton";
import {
  SectionTabs,
  SectionTabsList,
  SectionTabsTrigger,
  SectionTabsWrapper,
} from "@/components/section-tabs";
import { Badge } from "@/components/ui/badge";

const tabs = [
  "participations",
  "invitations",
  "organizers",
  "duplicates",
] as const;

export function ParticipationTabs({
  counts,
  pending,
  children,
  ...props
}: Pick<
  ComponentProps<typeof SectionTabs>,
  "value" | "onValueChange" | "children"
> & {
  counts: Partial<Record<(typeof tabs)[number], number | null>>;
  pending?: boolean;
}) {
  const t = useTranslations("participations");
  return (
    <SectionTabsWrapper>
      <SectionTabs {...props}>
        <SectionTabsList
          aria-label={t("page.label")}
          aria-hidden={pending}
          inert={pending}
        >
          {tabs.map((item) => {
            const count = counts[item];
            const loadingCount = pending && count === undefined;
            return (
              <SectionTabsTrigger
                key={item}
                value={item}
                disabled={pending}
                data-testid={pending ? undefined : `participation-tab-${item}`}
              >
                {t(`surface.tabs.${item}`)}
                <span
                  aria-hidden={count == null || undefined}
                  className={cn(
                    "shrink-0",
                    count == null && !loadingCount && "invisible",
                  )}
                >
                  <Badge variant="secondary" data-count={count ?? undefined}>
                    <span className="tabular-nums">
                      {loadingCount ? (
                        <InvisibleLabelSkeleton>0</InvisibleLabelSkeleton>
                      ) : (
                        (count ?? 0)
                      )}
                    </span>
                  </Badge>
                </span>
              </SectionTabsTrigger>
            );
          })}
        </SectionTabsList>
        {children}
      </SectionTabs>
    </SectionTabsWrapper>
  );
}
