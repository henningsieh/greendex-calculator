"use client";

import { use } from "react";

/**
 * Reads a permission that may already be known or still be in flight.
 *
 * A pending promise leaves the decision to the nearest Suspense boundary, so
 * callers can keep the authorized page around the boundary instead of
 * awaiting the optional grant before rendering. The hook must be used inside
 * that boundary, like any other `use(promise)` consumer.
 */
export function useDeferredPermission(
  permission: boolean | Promise<boolean>,
): boolean {
  return typeof permission === "boolean" ? permission : use(permission);
}
