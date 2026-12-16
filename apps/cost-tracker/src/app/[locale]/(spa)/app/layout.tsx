import { getTranslations } from "@greendex/i18n/server";
import { Suspense } from "react";

import { resolveDestinationAvailability } from "@/features/shell/access";
import { ConfirmationProvider } from "@/features/shell/components/confirmation-provider";
import { DestinationColumn } from "@/features/shell/components/destination-column";
import { SpaNotifications } from "@/features/shell/components/notifications";
import { PanelControls } from "@/features/shell/components/panel-controls";
import { ShellSkeleton } from "@/features/shell/components/shell-skeleton";
import { AccountIdentityProvider } from "@/features/shell/components/spa/account-identity";
import { SpaLanguagePreferenceProvider } from "@/features/shell/components/spa/language-preference";
import { ShellWorkArea } from "@/features/shell/components/spa/shell-work-area";
import { resolveDestinations } from "@/features/shell/destinations";
import { requireSession } from "@/lib/session";
import {
  getQueryClient,
  HydrateClient,
} from "@/lib/tanstack-react-query/hydration";
import { readShellPanelPreference } from "@/lib/ui-preferences/server";

import "@/ui-sdk/shell.css";

/**
 * The shell above every `/app` page.
 *
 * Server-rendered on purpose: destinations come from the existing permission
 * gates and the panel state comes from a cookie. The client providers share
 * notifications and confirmations across all three route slots.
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
      <div data-spa-root="" className="contents">
        <SpaNotifications>
          <ConfirmationProvider>
            <SpaLanguagePreferenceProvider>
              <ShellBoundary context={context} panel={panel}>
                {children}
              </ShellBoundary>
            </SpaLanguagePreferenceProvider>
          </ConfirmationProvider>
        </SpaNotifications>
      </div>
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
  const { user } = await requireSession();
  const queryClient = getQueryClient();
  const t = await getTranslations("shell");
  const [availability, panelState] = await Promise.all([
    resolveDestinationAvailability(queryClient),
    readShellPanelPreference(),
  ]);
  const workspacePanelState = {
    open: panelState.open,
    width: panelState.width,
    expanded: panelState.expanded,
  };

  return (
    <AccountIdentityProvider user={{ name: user.name, email: user.email }}>
      <div
        data-shell="region"
        data-panel={panelState.open ? "open" : "closed"}
        data-panel-expanded={panelState.expanded ? "true" : "false"}
        style={
          { "--panel-width": `${panelState.width}px` } as React.CSSProperties
        }
        className="flex h-svh w-full overflow-hidden bg-background text-foreground"
      >
        <DestinationColumn entries={resolveDestinations(availability)} />

        <HydrateClient client={queryClient}>
          <ShellWorkArea
            availability={availability}
            context={context}
            panel={panel}
            workspaceTitle={t("panel.title")}
            workspaceControls={<PanelControls state={workspacePanelState} />}
            panelState={workspacePanelState}
          >
            {children}
          </ShellWorkArea>
        </HydrateClient>
      </div>
    </AccountIdentityProvider>
  );
}
