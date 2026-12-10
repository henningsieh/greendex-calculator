import { DestinationPlaceholder } from "@/features/shell/components/spa/destination-placeholder";
import { DestinationPlaceholderSkeleton } from "@/features/shell/components/spa/destination-placeholder-skeleton";
import { AsyncRegion } from "@/ui-sdk/async-region";

/** Synchronous shell; the copy streams inside its own boundary. */
export default function PartnersPage() {
  return (
    <AsyncRegion fallback={<DestinationPlaceholderSkeleton />}>
      <DestinationPlaceholder labelKey="nav.partnerOrganizations" />
    </AsyncRegion>
  );
}
