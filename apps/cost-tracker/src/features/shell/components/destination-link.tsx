"use client";

import type { Destination } from "@/features/shell/types";
import { usePathname } from "@/lib/i18n/routing";
import { Link } from "@/lib/i18n/routing";
import { cn } from "@/lib/utils";
import { EntityIcon } from "@/ui-sdk/entity-icon";

import motion from "@/ui-sdk/motion.module.css";

/**
 * One destination. A client leaf only because the current path decides which
 * entry is marked; everything around it is server-rendered.
 */
export function DestinationLink({
  destination,
  label,
}: {
  destination: Destination;
  label: string;
}) {
  const pathname = usePathname();
  const current =
    destination.match === "exact"
      ? pathname === destination.href
      : pathname === destination.href ||
        pathname.startsWith(`${destination.href}/`);

  return (
    <li className="relative">
      <Link
        href={destination.href}
        aria-label={label}
        aria-current={current ? "page" : undefined}
        data-active={current ? "true" : undefined}
        data-testid={`destination-${destination.id}`}
        className={cn(
          motion.markerControl,
          motion.destination,
          "relative flex size-11 items-center justify-center rounded-xl text-muted-foreground",
          "hover:bg-accent hover:text-brand",
          "data-active:bg-accent/70 data-active:text-brand",
          "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none",
        )}
      >
        <EntityIcon entity={destination.icon} className="size-5" />
      </Link>
      {current ? (
        <span
          aria-hidden="true"
          className="absolute inset-y-2.5 -left-2 w-0.5 rounded-full bg-brand"
        />
      ) : null}
    </li>
  );
}
