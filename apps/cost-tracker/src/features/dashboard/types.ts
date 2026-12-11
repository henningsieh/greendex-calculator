import type { Outputs } from "@/lib/orpc/router";

/** What the Dashboard reads once, on the server, inside its Suspense boundary. */
export interface DashboardData {
  hosted: Outputs["projects"]["listHosted"];
  partner: Outputs["projects"]["listPartner"];
  /** `null` when the caller has no Claim Review scope at all. */
  claimsToReview: number | null;
}
