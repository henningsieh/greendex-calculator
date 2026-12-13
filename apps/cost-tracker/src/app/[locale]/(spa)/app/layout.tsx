import { getTranslations } from "@greendex/i18n/server";
import { connection } from "next/server";
import { Suspense } from "react";

import { resolveDestinationAvailability } from "@/features/shell/access";
import { DestinationColumn } from "@/features/shell/components/destination-column";
import { SpaNotifications } from "@/features/shell/components/notifications";
import { PanelOpenTrigger } from "@/features/shell/components/panel-controls";
import { ShellSkeleton } from "@/features/shell/components/shell-skeleton";
import { SidePanel } from "@/features/shell/components/side-panel";
import { resolveDestinations } from "@/features/shell/destinations";
import { readShellPanelPreference } from "@/lib/ui-preferences/server";

import "@/ui-sdk/shell.css";

/**
 * The shell above every `/app` page.
 *
 * Server-rendered on purpose: destinations come from the existing permission
 * gates, the panel state comes from a cookie, and the only client components are
 * leaves (one navigation link, the panel's controls). Nothing wraps the page, so
 * the instant validator can still render it on the server.
 */
export default function SpaAppLayout({
  children,
  context,
  panel,
}: Readonly<{
  children: React.ReactNode;
  context: React.ReactNode;
  panel: React.ReactNode;
}>) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <SpaNotifications>
        <ShellBoundary context={context} panel={panel}>
          {children}
        </ShellBoundary>
      </SpaNotifications>
    </Suspense>
  );
}

async function ShellBoundary({
  children,
  context,
  panel,
}: Readonly<{
  children: React.ReactNode;
  context: React.ReactNode;
  panel: React.ReactNode;
}>) {
  await connection();
  const t = await getTranslations("shell");
  const [availability, panelState] = await Promise.all([
    resolveDestinationAvailability(),
    readShellPanelPreference(),
  ]);

  return (
    <div
      data-shell="region"
      data-panel={panelState.open ? "open" : "closed"}
      data-panel-expanded={panelState.expanded ? "true" : "false"}
      style={{ "--panel-width": `${panelState.width}px` } as React.CSSProperties}
      className="flex h-svh w-full overflow-hidden bg-background text-foreground"
    >
      <DestinationColumn entries={resolveDestinations(availability)} />

      <div className="relative flex min-w-0 flex-1">
        {context}
        <main
          data-shell-region="work"
          data-work="region"
          className="relative min-w-0 flex-1 overflow-y-auto"
        >
          {children}
          <PanelOpenTrigger />
        </main>

        <SidePanel state={panelState} panelTitle={t("panel.title")}>
          {panel}
        </SidePanel>
      </div>
    </div>
  );
}
