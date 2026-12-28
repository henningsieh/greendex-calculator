import "server-only";
import { ORPCError } from "@orpc/server";

import { requirePartnersAccess } from "@/features/partnerships/spa-access";
import { ErrorReason } from "@/lib/orpc/error-presentation";
import { AsyncRegion } from "@/ui-sdk/async-region";

import { PartnerPanelFrame } from "./partner-panel-frame";
import { PartnerProfile } from "./partner-profile";
import { PartnersContext } from "./partners-context";
import { PartnersInbox } from "./partners-inbox";
import {
  partnersMainClass,
  PartnersContextSkeleton,
  PartnersMainSkeleton,
  PartnersRowsSkeleton,
} from "./partners-skeleton";

type SlotProps = {
  slot: "context" | "main" | "panel";
  params?: Promise<{ organizationId: string }>;
};

export function PartnersSlot({ slot, params }: SlotProps) {
  const fallback =
    slot === "context" ? (
      <PartnersContextSkeleton record={params !== undefined} />
    ) : slot === "main" ? (
      <PartnersMainSkeleton inbox={params === undefined} />
    ) : (
      <PartnersRowsSkeleton />
    );

  return (
    <AsyncRegion recovery="server" fallback={fallback}>
      <AuthorizedSlot slot={slot} params={params} />
    </AsyncRegion>
  );
}

async function AuthorizedSlot({ slot, params }: SlotProps) {
  let activeOrganizationId: string;
  try {
    activeOrganizationId = await requirePartnersAccess();
  } catch (error) {
    if (!(error instanceof ORPCError) || error.code !== "FORBIDDEN") throw error;
    if (slot !== "main") return null;
    return (
      <div
        data-testid="partners-denied"
        role="alert"
        className={partnersMainClass}
      >
        <ErrorReason reason="ACCESS_DENIED" />
      </div>
    );
  }

  const partnerId = params ? (await params).organizationId : null;
  switch (slot) {
    case "context":
      return <PartnersContext key={activeOrganizationId} partnerId={partnerId} />;
    case "panel":
      return (
        <PartnerPanelFrame
          activeOrganizationId={activeOrganizationId}
          partnerId={partnerId}
        />
      );
    case "main":
      return partnerId ? (
        <PartnerProfile
          key={JSON.stringify([activeOrganizationId, partnerId])}
          partnerId={partnerId}
        />
      ) : (
        <PartnersInbox
          key={activeOrganizationId}
          activeOrganizationId={activeOrganizationId}
        />
      );
  }
}
