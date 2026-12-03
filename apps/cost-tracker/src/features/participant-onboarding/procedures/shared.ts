import { createHash } from "node:crypto";

import "server-only";
import { hasOrganizationRole } from "@greendex/auth";
import { ORGANIZATION_ROLES } from "@greendex/auth/permissions";
import { z } from "zod";

import {
  CURRENT_PARTICIPANT_AGREEMENT_VERSION,
  isPublishedAgreement,
} from "@/features/participant-onboarding/participant-agreement";
import type { ParticipantAgreementVersion } from "@/features/participant-onboarding/types";
import {
  createSituationErrors,
  type SituationErrorConstructors,
} from "@/lib/orpc/errors";

export const secretHash = (secret: string) =>
  createHash("sha256").update(secret).digest("hex");
export const success = z.object({ success: z.literal(true) });

export const invitationResult = z.object({
  invitationId: z.string(),
  // Returned once at issuance, like registration-link secrets: the emailed
  // link carries it, and the server only stores its hash. Duplicate issuance
  // reports the live identity with a null secret instead of resending.
  secret: z.string().nullable(),
  delivery: z.enum(["sent", "failed", "already-issued"]),
});

// Partner invitations stay redeemable for 48 hours from issuance.
export const INVITATION_TTL_MS = 48 * 60 * 60 * 1000;

export function shouldGrantParticipantRole(role: string): boolean {
  return (
    hasOrganizationRole(role, ORGANIZATION_ROLES.ProjectCoordinator) &&
    ![
      ORGANIZATION_ROLES.Participant,
      ORGANIZATION_ROLES.OrganizationOwner,
      ORGANIZATION_ROLES.OrganizationAdmin,
    ].some((existing) =>
      role.split(",").some((value) => value.trim() === existing),
    )
  );
}

export function makeRequirePublishedAgreement(
  currentAgreement: () => ParticipantAgreementVersion = () =>
    CURRENT_PARTICIPANT_AGREEMENT_VERSION,
) {
  return function requirePublishedAgreement(
    errors: Pick<SituationErrorConstructors, "BAD_REQUEST">,
  ) {
    const version = currentAgreement();
    if (!isPublishedAgreement(version))
      throw createSituationErrors(errors).agreementUnavailable();
    return version;
  };
}

export type RequirePublishedAgreement = ReturnType<
  typeof makeRequirePublishedAgreement
>;
