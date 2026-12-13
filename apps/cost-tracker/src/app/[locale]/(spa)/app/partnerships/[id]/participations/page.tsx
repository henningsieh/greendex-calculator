import { ParticipationPlaceholder } from "@/features/projects/components/spa/participation-placeholder";
import { ParticipationPlaceholderSkeleton } from "@/features/projects/components/spa/participation-placeholder-skeleton";
import { AsyncRegion } from "@/ui-sdk/async-region";

export default function Page() {
  return (
    <AsyncRegion fallback={<ParticipationPlaceholderSkeleton />}>
      <ParticipationPlaceholder view="participations" />
    </AsyncRegion>
  );
}
