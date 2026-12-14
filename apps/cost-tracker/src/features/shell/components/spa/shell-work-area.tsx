"use client";

import type { ReactNode } from "react";

import { PanelOpenTrigger } from "@/features/shell/components/panel-controls";
import { usePathname } from "@/lib/i18n/routing";

export function ShellWorkArea({
  children,
  context,
  panel,
}: {
  children: ReactNode;
  context: ReactNode;
  panel: ReactNode;
}) {
  const settings = usePathname() === "/app/settings";

  return (
    <div className="relative flex min-w-0 flex-1">
      {!settings && context}
      <main
        data-shell-region="work"
        data-work={settings ? undefined : "region"}
        className={`relative min-w-0 flex-1 ${settings ? "overflow-hidden" : "overflow-y-auto"}`}
      >
        {children}
        {!settings && <PanelOpenTrigger />}
      </main>
      {!settings && panel}
    </div>
  );
}
