"use client";
import { createContext } from "react";

type Report = (error: unknown, organizationFacts: boolean) => void;

// The query client outlives individual route groups. A mounted shell may
// handle grouped background errors instead of the legacy viewport.
export function createRefreshErrors() {
  let active: Report | undefined;
  return {
    subscribe(report: Report) {
      active = report;
      return () => {
        if (active === report) active = undefined;
      };
    },
    report(error: unknown, organizationFacts: boolean) {
      if (!active) return false;
      active(error, organizationFacts);
      return true;
    },
  };
}
export const RefreshErrors = createContext<ReturnType<
  typeof createRefreshErrors
> | null>(null);
