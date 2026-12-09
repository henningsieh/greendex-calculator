import "server-only";
import { ORPCError } from "@orpc/client";

import { orpc } from "@/lib/orpc/orpc";

/**
 * One Project for the middle page and the side panel.
 *
 * Deliberately not wrapped in React `cache`: the call awaits `io()` inside the
 * oRPC middleware, and a cached promise keeps the cancellation of an aborted
 * render, which then surfaces as an internal error. Two reads are cheaper than
 * that class of bug.
 *
 * Only a genuine "not found" becomes `null`, which the callers turn into
 * `notFound()`. An expired session, a missing permission or an internal failure
 * is rethrown, so an error boundary can say what happened instead of pretending
 * the record does not exist.
 */
export async function readProject(projectId: string) {
  try {
    return await orpc.projects.get({ projectId });
  } catch (error) {
    if (error instanceof ORPCError && error.code === "NOT_FOUND") return null;
    throw error;
  }
}
