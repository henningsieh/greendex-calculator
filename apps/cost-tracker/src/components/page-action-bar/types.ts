import type { ReactNode } from "react";

import type { AppHref } from "@/app/routes";

export type PageActionTrigger = () => HTMLElement | null;

export type PageAction = { id: string; label: string; icon?: ReactNode } & (
  | { kind: "link"; href: AppHref; transitionTypes?: string[] }
  | {
      kind: "command";
      onSelect: (trigger: PageActionTrigger) => void;
      disabled?: boolean;
      primary?: boolean;
      /** Button tone; defaults to `default` for primary, `outline` otherwise. */
      variant?: "default" | "outline" | "ghost";
      /** Trailing actions (e.g. a guide opener) sit at the bar's end edge. */
      align?: "start" | "end";
    }
);
