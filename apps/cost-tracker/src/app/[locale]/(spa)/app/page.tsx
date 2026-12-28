import type { Metadata } from "next";

import { Dashboard } from "@/features/dashboard/components/dashboard";
import { DashboardSkeleton } from "@/features/dashboard/components/dashboard-skeleton";
import { AsyncRegion } from "@/ui-sdk/async-region";

export const metadata: Metadata = { title: "Dashboard" };

/**
 * Synchronous page: the figures arrive inside their own boundary, so the
 * DevTools Suspense panel can hold this layer pending and show the skeleton.
 */
export default function DashboardPage() {
  return (
    <AsyncRegion recovery="server" fallback={<DashboardSkeleton />}>
      <Dashboard />
    </AsyncRegion>
  );
}
