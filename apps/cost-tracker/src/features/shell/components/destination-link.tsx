"use client";

import { Tooltip, TooltipTrigger, TooltipContent } from "@ui-sdk/react/tooltip";
import type { ReactNode } from "react";

import type { AppHref } from "@/app/routes";
import type { Destination } from "@/features/shell/types";
import { usePathname, Link } from "@/lib/i18n/routing";
import { cn } from "@/lib/utils";
import { EntityIcon } from "@/ui-sdk/entity-icon";

import motion from "@/ui-sdk/motion.module.css";

export function SidebarLink({
  href,
  label,
  current = false,
  testId,
  children,
  className,
}: {
  href: AppHref;
  label: string;
  current?: boolean;
  testId?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Tooltip type="label" delay={300} closeDelay={80}>
      <TooltipTrigger
        render={<Link href={href} />}
        aria-label={label}
        aria-current={current ? "page" : undefined}
        data-active={current ? "true" : undefined}
        data-testid={testId}
        className={cn(
          motion.destination,
          "relative flex size-11 shrink-0 items-center justify-center rounded-xl border-0 bg-transparent p-0 no-underline shadow-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none",
          className,
        )}
      >
        {children}
      </TooltipTrigger>
      <TooltipContent
        side="right"
        sideOffset={12}
        className={cn(
          motion.destinationHint,
          "z-50 max-w-56 rounded-lg border border-border bg-popover px-3 py-2 text-xs font-medium text-popover-foreground shadow-md",
        )}
      >
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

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
      <SidebarLink
        href={destination.href}
        label={label}
        current={current}
        testId={`destination-${destination.id}`}
      >
        <EntityIcon entity={destination.icon} className="size-5" />
      </SidebarLink>
      {current ? (
        <span
          aria-hidden="true"
          className="absolute inset-y-2.5 -left-2 w-0.5 rounded-full bg-brand"
        />
      ) : null}
    </li>
  );
}
