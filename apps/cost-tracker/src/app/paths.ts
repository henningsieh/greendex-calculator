import type { AppHref } from "@/app/routes";

/**
 * A destination the server already resolved and validated: an onboarding
 * decision, an invitation target, or a setup-link continuation.
 *
 * These arrive through the procedure contract as plain strings, so the cast
 * belongs here rather than at every caller. Callers that build a path from an
 * id use the builders below instead.
 */
export function destinationHref(destination: string): AppHref {
  return destination as AppHref;
}

/**
 * Builders for the dynamic Project and Project Partnership paths.
 *
 * A template literal widens to `string` once an id is interpolated, so every
 * caller used to repeat the same cast. The cast lives here instead: callers
 * pass a raw id, and encoding plus the typed-href union stay in one place.
 */
export function spaProjectPath(projectId: string): AppHref {
  return `/app/projects/${encodeURIComponent(projectId)}`;
}

export function spaPartnerPath(organizationId: string): AppHref {
  return `/app/partners/${encodeURIComponent(organizationId)}`;
}
export function spaClaimReviewPath(partnershipId: string, search = ""): AppHref {
  const path = `/app/claim-reviews/${encodeURIComponent(partnershipId)}`;
  return (search ? `${path}?${search}` : path) as AppHref;
}

export function spaProjectPeoplePath(projectId: string): AppHref {
  return `${spaProjectPath(projectId)}?panel=people` as AppHref;
}

export function projectPath(projectId: string): AppHref {
  return `/projects/${encodeURIComponent(projectId)}` as AppHref;
}

export function projectParticipantsPath(projectId: string): AppHref {
  return `${projectPath(projectId)}/participants` as AppHref;
}

export function partnershipPath(partnershipId: string): AppHref {
  return `/partnerships/${encodeURIComponent(partnershipId)}` as AppHref;
}

export function partnershipParticipationsPath(partnershipId: string): AppHref {
  return `${partnershipPath(partnershipId)}/participations` as AppHref;
}

export function participationPath(
  partnershipId: string,
  participationId: string,
): AppHref {
  return `${partnershipParticipationsPath(partnershipId)}/${encodeURIComponent(
    participationId,
  )}` as AppHref;
}

export function partnershipClaimPath(partnershipId: string): AppHref {
  return `${partnershipPath(partnershipId)}/claim` as AppHref;
}

export function partnershipClaimReviewPath(partnershipId: string): AppHref {
  return `${partnershipPath(partnershipId)}/claim/review` as AppHref;
}

export function setupLinkPath(id: string): AppHref {
  return `/setup-links/${encodeURIComponent(id)}`;
}

export function participantRegistrationLinkPath(id: string): AppHref {
  return `/participant-links/${encodeURIComponent(id)}`;
}

/** Keep external entry links unprefixed so request localization selects the locale. */
export function shareableEntryUrl(
  path: AppHref,
  secret: string,
  origin: string,
): string {
  const url = new URL(path, origin);
  url.searchParams.set("secret", secret);
  return url.toString();
}
