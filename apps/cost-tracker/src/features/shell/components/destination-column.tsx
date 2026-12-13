import { getTranslations } from "@greendex/i18n/server";
import { Settings2Icon } from "lucide-react";

import {
  DestinationLink,
  SidebarLink,
} from "@/features/shell/components/destination-link";
import type { Destination } from "@/features/shell/types";
import { StarWreath } from "@/ui-sdk/star-wreath";

/** The icon column: server-rendered, with one client leaf per destination. */
export async function DestinationColumn({
  entries,
}: {
  entries: readonly Destination[];
}) {
  const t = await getTranslations("shell");

  return (
    <nav
      aria-label={t("nav.primaryLabel")}
      data-shell-region="destinations"
      className="flex w-16 shrink-0 flex-col items-center gap-3 border-r border-border bg-background py-4"
    >
      <SidebarLink href="/app" label={t("brand.name")} className="size-10">
        <StarWreath size={26} />
      </SidebarLink>

      <ul className="flex flex-1 flex-col items-center gap-1.5">
        {entries.map(function (destination) {
          return (
            <DestinationLink
              key={destination.id}
              destination={destination}
              label={t(destination.labelKey)}
            />
          );
        })}
      </ul>

      <SidebarLink href="/app/settings" label={t("account.settings")}>
        <Settings2Icon aria-hidden="true" className="size-5" />
      </SidebarLink>
    </nav>
  );
}
