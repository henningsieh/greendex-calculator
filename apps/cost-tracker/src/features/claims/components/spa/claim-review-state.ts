import { getORPCErrorPresentation } from "@/lib/orpc/error-message";

const unavailableCodes = new Set([
  "CONFLICT",
  "FORBIDDEN",
  "NOT_FOUND",
  "UNAUTHORIZED",
]);

// Refusals that mean the selected Claim is not reviewable for this viewer.
// These are expected states, not transient load failures.
const unavailableReasons = new Set([
  "ACCESS_DENIED",
  "ACTIVE_ORGANIZATION_REQUIRED",
  "CLAIM_NOT_FOUND",
  "CLAIM_REVIEW_UNAVAILABLE",
  "HOSTING_CLAIM_REVIEW_REQUIRED",
  "ORGANIZATION_CHANGED",
  "ORGANIZATION_MEMBERSHIP_REQUIRED",
  "PARTNER_COORDINATION_REQUIRED",
  "PROJECT_PARTNERSHIP_NOT_FOUND",
  "RESOURCE_NOT_FOUND",
  "SESSION_REQUIRED",
  "STATE_CONFLICT",
]);

export function isClaimReviewUnavailableError(error: unknown): boolean {
  const code =
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
      ? error.code
      : undefined;
  return (
    (code !== undefined && unavailableCodes.has(code)) ||
    unavailableReasons.has(getORPCErrorPresentation(error).key)
  );
}
