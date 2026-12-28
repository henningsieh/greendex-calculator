import type { Outputs } from "@/lib/orpc/router";

/** What the Dashboard reads once, on the server, inside its Suspense boundary. */
export interface DashboardData {
  hosted: Outputs["projects"]["listHosted"] | null;
  partner: Outputs["projects"]["listPartner"] | null;
  claimsToReview: number | null;
}
