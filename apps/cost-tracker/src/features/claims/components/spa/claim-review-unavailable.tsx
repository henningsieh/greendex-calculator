"use client";

import { ErrorReason } from "@/lib/orpc/error-presentation";

export function ClaimReviewUnavailable({
  testId = "claim-review-unavailable",
}: {
  testId?: string;
}) {
  return (
    <div className="text-sm" data-testid={testId} role="alert">
      <ErrorReason reason="ACCESS_DENIED" />
    </div>
  );
}
