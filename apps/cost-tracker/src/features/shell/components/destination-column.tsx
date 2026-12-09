import { getTranslations } from "@greendex/i18n/server";
import { Settings2Icon } from "lucide-react";

import { DestinationLink } from "@/features/shell/components/destination-link";
import type { Destination } from "@/features/shell/types";
import { Link } from "@/lib/i18n/routing";
import { cn } from "@/lib/utils";
import { StarWreath } from "@/ui-sdk/star-wreath";

import motion from "@/ui-sdk/motion.module.css";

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
      <Link
        href="/app"
        aria-label={t("brand.name")}
        className="flex size-10 items-center justify-center rounded-xl transition-colors hover:bg-accent"
      >
        <StarWreath size={26} />
      </Link>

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

      <Link
        href="/app/settings"
        aria-label={t("account.settings")}
        className={cn(
          motion.iconControl,
          "flex size-11 items-center justify-center rounded-xl text-muted-foreground hover:bg-accent hover:text-brand focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        )}
      >
        <Settings2Icon aria-hidden="true" className="size-5" />
      </Link>
    </nav>
  );
}
