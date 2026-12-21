"use client";

import {
  Tabs,
  TabsIndicator,
  TabsList,
  TabsPanel,
  TabsTab,
} from "@ui-sdk/react/tabs";
import { cn } from "cn";
import type { ComponentProps, ReactNode } from "react";

import { useHydrated } from "@/hooks/use-hydrated";

import styles from "./underline-tabs.module.css";

export function UnderlineTabs(props: ComponentProps<typeof Tabs>) {
  return <Tabs {...props} />;
}

type UnderlineTabsListProps = Omit<
  ComponentProps<typeof TabsList>,
  "children" | "className"
> & {
  children: ReactNode;
  className?: string;
  scrollable?: boolean;
};

export function UnderlineTabsList({
  children,
  className,
  scrollable,
  ...props
}: UnderlineTabsListProps) {
  return (
    <TabsList
      className={cn(styles.list, scrollable && styles.scrollable, className)}
      {...props}
    >
      {children}
      <TabsIndicator className={styles.indicator} />
    </TabsList>
  );
}

export function UnderlineTabsTab({
  className,
  disabled,
  ...props
}: ComponentProps<typeof TabsTab>) {
  const hydrated = useHydrated();
  return (
    <TabsTab
      className={cn(styles.tab, className)}
      disabled={!hydrated || disabled}
      {...props}
    />
  );
}

export function UnderlineTabsPanel(props: ComponentProps<typeof TabsPanel>) {
  return <TabsPanel {...props} />;
}
