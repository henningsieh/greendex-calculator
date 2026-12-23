import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

import { env } from "@/env";

export function groupOrganizerInvitationSecret(invitationId: string): string {
  return createHmac("sha256", env.BETTER_AUTH_SECRET)
    .update(`greendex:group-organizer-invitation:v1:${invitationId}`)
    .digest("base64url");
}

export function isGroupOrganizerInvitationSecret(
  invitationId: string,
  secret: string,
): boolean {
  const expected = Buffer.from(groupOrganizerInvitationSecret(invitationId));
  const received = Buffer.from(secret);
  return (
    expected.length === received.length && timingSafeEqual(expected, received)
  );
}
