import { createEmailSender, createTransporter } from "@greendex/email";

import { env } from "@/env";

export const emailSender = createEmailSender({
  baseUrl: env.NEXT_PUBLIC_BASE_URL,
  sender: env.SMTP_SENDER,
  transporter: createTransporter({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    auth: { user: env.SMTP_USERNAME, pass: env.SMTP_PASSWORD },
  }),
});

export function sendParticipantInvitation({
  email,
  invitationId,
  secret,
}: {
  email: string;
  invitationId: string;
  secret: string;
}) {
  return emailSender.sendParticipantInvitation({
    email,
    inviteLink: `${env.NEXT_PUBLIC_BASE_URL}/participant-invitations/${invitationId}?secret=${encodeURIComponent(secret)}`,
  });
}

export function sendGroupOrganizerInvitation({
  email,
  invitationId,
  secret,
}: {
  email: string;
  invitationId: string;
  secret: string;
}) {
  return emailSender.sendGroupOrganizerInvitation({
    email,
    inviteLink: `${env.NEXT_PUBLIC_BASE_URL}/group-organizer-invitations/${invitationId}#${secret}`,
  });
}
