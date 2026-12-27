import { PartnersSlot } from "@/features/partnerships/components/spa/partners-slot";

export default function PartnerPage({
  params,
}: {
  params: Promise<{ organizationId: string }>;
}) {
  return <PartnersSlot slot="context" params={params} />;
}
