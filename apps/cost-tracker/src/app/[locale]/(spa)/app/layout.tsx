import { getTranslations } from "@greendex/i18n/server";
import { connection } from "next/server";
import { Suspense } from "react";

import { resolveDestinationAvailability } from "@/features/shell/access";
import { ShellFrame } from "@/features/shell/components/shell-frame";
import { ShellSkeleton } from "@/features/shell/components/shell-skeleton";
import { resolveDestinations } from "@/features/shell/destinations";
import { readShellPanelPreference } from "@/lib/ui-preferences/server";

/**
 * The shell above every `/app` page.
 *
 * Destinations are resolved on the server from the existing permission gates,
 * so the client never holds a permission rule and never renders an entry the
 * caller may not open. The Suspense boundary keeps the shell's own first paint
 * out of the request-time data path.
 */
export default function SpaAppLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <ShellBoundary>{children}</ShellBoundary>
    </Suspense>
  );
}

async function ShellBoundary({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  await connection();
  const t = await getTranslations("shell");
  const [availability, initialPanel] = await Promise.all([
    resolveDestinationAvailability(),
    readShellPanelPreference(),
  ]);

  return (
    <ShellFrame
      entries={resolveDestinations(availability)}
      initialPanel={initialPanel}
      panelTitle={t("panel.title")}
    >
      {children}
    </ShellFrame>
  );
}
