import "server-only";
import { headers } from "next/headers";
import { unstable_rethrow } from "next/navigation";

import { hasCostTrackerPermissions } from "@/lib/orpc/middleware";
import { isPresentationRefusal } from "@/lib/orpc/presentation-refusal";

export async function canManagePartnerships(
  action: "create" | "delete",
): Promise<boolean> {
  try {
    return await hasCostTrackerPermissions(await headers(), {
      projectPartnership: [action],
    });
  } catch (error) {
    unstable_rethrow(error);
    if (!isPresentationRefusal(error))
      console.error("Partnership action permission lookup failed", {
        action,
        type: error instanceof Error ? error.name : typeof error,
      });
    return false;
  }
}
