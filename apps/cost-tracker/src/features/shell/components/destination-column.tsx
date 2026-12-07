"use client";

import { useTranslations } from "@greendex/i18n/client";
import { Button } from "@ui-sdk/react/button";
import { Settings2Icon } from "lucide-react";

import { StarWreath } from "@/components/brand/star-wreath";
import { EntityIcon } from "@/components/entity-icon";
import { activeDestination } from "@/features/shell/destinations";
import type { Destination } from "@/features/shell/types";
import { Link, usePathname } from "@/lib/i18n/routing";
import { cn } from "@/lib/utils";
import { viewTransitionType } from "@/lib/view-transitions";

/**
 * The icon column: one button per destination, nothing else.
 *
 * A destination that the caller may not open is not rendered at all, so the
 * column never offers a refusal. The active entry keeps `aria-current="page"`
 * for assistive technology and `data-active` for styling, so the visual state
 * and the announced state cannot drift.
 */
export function DestinationColumn({
  entries,
}: {
  entries: readonly Destination[];
}) {
  const t = useTranslations("shell");
  const pathname = usePathname();
  const active = activeDestination(pathname, entries);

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
          const current = active?.id === destination.id;

          return (
            <li key={destination.id}>
              <Button
                aria-current={current ? "page" : undefined}
                aria-label={t(destination.labelKey)}
                data-active={current ? "true" : undefined}
                data-testid={`destination-${destination.id}`}
                render={
                  <Link
                    href={destination.href}
                    transitionTypes={[viewTransitionType.forward]}
                  />
                }
                className={cn(
                  "group/destination relative flex size-11 items-center justify-center rounded-xl text-muted-foreground transition-[background-color,color] duration-150",
                  "hover:bg-accent hover:text-accent-foreground",
                  "data-active:bg-accent/70 data-active:text-primary",
                  "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none",
                )}
              >
                <span
                  aria-hidden="true"
                  className="absolute inset-y-2.5 -left-3 w-0.5 rounded-full bg-primary opacity-0 transition-opacity group-hover/destination:opacity-40 group-data-active/destination:opacity-100"
                />
                <EntityIcon entity={destination.icon} className="size-5" />
              </Button>
            </li>
          );
        })}
      </ul>

      <Button
        aria-label={t("account.settings")}
        data-testid="destination-account"
        render={
          <Link
            href="/app/settings"
            transitionTypes={[viewTransitionType.forward]}
          />
        }
        className="flex size-11 items-center justify-center rounded-xl text-muted-foreground transition-[background-color,color] hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <Settings2Icon aria-hidden="true" className="size-5" />
      </Button>
    </nav>
  );
}
