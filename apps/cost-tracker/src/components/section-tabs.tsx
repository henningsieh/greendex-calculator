import type { ComponentProps, ReactNode } from "react";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

/**
 * Page section tabs (Account settings, Hosted/Partner scope, Partner
 * Organizations). One underlined `line` rhythm at one position so section
 * tabs are pixel-perfect across pages.
 *
 * Style and position are locked here, not at call sites:
 * - `SectionTabsWrapper` provides `mt-10` for nested sections. Page-body tabs
 *   rely on the protected frame's gap instead.
 * - `SectionTabsRow` owns the trailing-accessory row
 *   (`flex flex-wrap items-center justify-between gap-x-6 gap-y-3`).
 * - `SectionTabsList` / `SectionTabsTrigger` hard-code `variant="line"`
 *   (`text-sm`). The `variant` and `className` props are omitted from their
 *   APIs so a caller cannot pick a different size again.
 *
 * Use this family for every page section tab. Raw `Tabs` with
 * `variant="line"` is not a section tab.
 */

type SectionTabsProps = Omit<
  ComponentProps<typeof Tabs>,
  "className" | "orientation"
>;

export function SectionTabs(props: SectionTabsProps) {
  return <Tabs orientation="horizontal" {...props} />;
}

export function SectionTabsWrapper({
  children,
  mode = "nested",
}: {
  children: ReactNode;
  mode?: "nested" | "page-body";
}) {
  return (
    <div className={mode === "nested" ? "mt-10" : undefined}>{children}</div>
  );
}

export function SectionTabsRow({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      {children}
    </div>
  );
}

type SectionTabsListProps = Omit<
  ComponentProps<typeof TabsList>,
  "className" | "variant"
>;

/* oxlint-disable shadcn/no-restyle -- The shared section family owns wrapping and the row-local active indicator. */
export function SectionTabsList(props: SectionTabsListProps) {
  return (
    <TabsList
      variant="line"
      className="flex w-full min-w-0 flex-wrap justify-start gap-x-6 group-data-horizontal/tabs:h-auto *:data-[slot=tabs-indicator]:hidden"
      {...props}
    />
  );
}

type SectionTabsTriggerProps = Omit<
  ComponentProps<typeof TabsTrigger>,
  "className" | "variant"
>;

export function SectionTabsTrigger(props: SectionTabsTriggerProps) {
  return (
    <TabsTrigger
      variant="line"
      className="h-auto max-w-full flex-none px-0 text-left wrap-break-word whitespace-normal after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-brand after:opacity-0 data-active:after:opacity-100"
      {...props}
    />
  );
}
/* oxlint-enable shadcn/no-restyle */

export function SectionTabsContent(props: ComponentProps<typeof TabsContent>) {
  return <TabsContent {...props} />;
}
