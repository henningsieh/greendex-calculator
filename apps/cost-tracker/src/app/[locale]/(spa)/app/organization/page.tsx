import { OrganizationDestination } from "@/features/organizations/components/spa/organization-destination";
import { OrganizationDestinationShapeSkeleton } from "@/features/organizations/components/spa/organization-destination-skeleton";
import { AsyncRegion } from "@/ui-sdk/async-region";

/** Synchronous shell; the active Organization streams inside its own boundary. */
export default function OrganizationPage() {
  return (
    <AsyncRegion
      recovery="server"
      fallback={<OrganizationDestinationShapeSkeleton />}
    >
      <OrganizationDestination />
    </AsyncRegion>
  );
}
