import { ORPCError } from "@orpc/client";
import { createRouterClient, type RouterClient } from "@orpc/server";

import { situationCatalog } from "@/lib/orpc/error-contract";
import type { pageAccessRouter } from "@/lib/orpc/page-access-router";

function pageRead(
  pathname: string,
):
  | ((client: RouterClient<typeof pageAccessRouter>) => Promise<unknown>)
  | undefined {
  if (/^\/claims\/?$/.test(pathname)) {
    return (client) => client.claimQueuePageAccess();
  }
  if (/^\/partner-organizations\/?$/.test(pathname)) {
    return (client) => client.partnershipListPageAccess();
  }
  if (/^\/organization(?:\/team)?\/?$/.test(pathname)) {
    return (client) => client.organizationPageAccess();
  }
  const review = /^\/partnerships\/([^/]+)\/claim\/review\/?$/.exec(pathname);
  if (review?.[1]) {
    const partnershipId = decodeURIComponent(review[1]);
    return (client) =>
      client.partnershipPageAccess({ partnershipId, review: true });
  }
  const workspace =
    /^\/partnerships\/([^/]+)\/participations(?:\/([^/]+))?\/?$/.exec(pathname);
  if (workspace?.[1]) {
    const partnershipId = decodeURIComponent(workspace[1]);
    const id = workspace[2] ? decodeURIComponent(workspace[2]) : undefined;
    return (client) =>
      client.participations.workspaceAccess({ partnershipId, id });
  }
  const match = /^\/projects\/([^/]+)\/participants\/?$/.exec(pathname);
  if (match?.[1]) {
    const projectId = decodeURIComponent(match[1]);
    return (client) => client.participations.hostedReportAccess({ projectId });
  }
  const project = /^\/projects\/([^/]+)\/?$/.exec(pathname);
  if (project?.[1]) {
    const projectId = decodeURIComponent(project[1]);
    return (client) => client.projectPageAccess({ projectId });
  }
  const claim = /^\/partnerships\/([^/]+)(?:\/claim)?\/?$/.exec(pathname);
  if (claim?.[1]) {
    const partnershipId = decodeURIComponent(claim[1]);
    return (client) =>
      client.partnershipPageAccess({ partnershipId, review: false });
  }
}

export async function isProtectedPageDenied(pathname: string, headers: Headers) {
  let read: ReturnType<typeof pageRead>;
  try {
    read = pageRead(pathname);
  } catch (error) {
    if (error instanceof URIError) return false;
    throw error;
  }
  if (!read) return false;

  const { pageAccessRouter } = await import("@/lib/orpc/page-access-router");
  const client = createRouterClient(pageAccessRouter, { context: { headers } });
  const decision = await client.authentication.onboardingNextStep({});
  if (decision.nextStep !== "continue") return false;
  try {
    await read(client);
    return false;
  } catch (error) {
    if (!(error instanceof ORPCError)) return false;
    const reason: unknown = error.data?.reason;
    return (
      error.code === "FORBIDDEN" &&
      reason !== situationCatalog.verifyEmail.reason &&
      reason !== situationCatalog.notMember.reason &&
      reason !== situationCatalog.selectOrganization.reason
    );
  }
}
