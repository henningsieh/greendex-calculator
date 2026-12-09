import { Suspense } from "react";

import {
  DestinationPlaceholder,
  DestinationPlaceholderSkeleton,
} from "@/features/shell/components/spa/destination-placeholder";

/** Synchronous shell; the copy streams inside its own boundary. */
export default function OrganizationPage() {
  return (
    <Suspense fallback={<DestinationPlaceholderSkeleton />}>
      <DestinationPlaceholder labelKey="nav.organization" />
    </Suspense>
  );
}
