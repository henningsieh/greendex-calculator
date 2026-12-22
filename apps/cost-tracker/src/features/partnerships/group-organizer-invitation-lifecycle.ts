import type { groupOrganizerInvitationsTable } from "@greendex/database/schema";

type InvitationStatus = typeof groupOrganizerInvitationsTable.$inferSelect.status;

export const groupOrganizerInvitationTransitions = {
  pending: {
    resend: "pending",
    accept: "accepted",
    cancel: "cancelled",
    archive: "cancelled",
    expire: "expired",
  },
  accepted: {},
  cancelled: {},
  expired: {},
} as const satisfies Record<
  InvitationStatus,
  Partial<Record<string, InvitationStatus>>
>;

type Event = keyof typeof groupOrganizerInvitationTransitions.pending;

export function invitationStatusAt(
  invitation: { status: InvitationStatus; expiresAt: Date },
  now: Date,
): InvitationStatus {
  return invitation.status === "pending" && invitation.expiresAt <= now
    ? groupOrganizerInvitationTransitions.pending.expire
    : invitation.status;
}

export function groupOrganizerInvitationTransition(
  status: InvitationStatus,
  event: Event,
) {
  return status === "pending"
    ? groupOrganizerInvitationTransitions.pending[event]
    : null;
}
