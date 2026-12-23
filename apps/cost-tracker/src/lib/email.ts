import { createEmailSender, createTransporter } from "@greendex/email";
import { getTranslations } from "@greendex/i18n/server";

import { env } from "@/env";
import type { LanguageCode } from "@/lib/i18n/types";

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

export async function sendGroupOrganizerInvitation({
  email,
  invitationId,
  secret,
  locale,
}: {
  email: string;
  invitationId: string;
  secret: string;
  locale: LanguageCode;
}) {
  const t = await getTranslations<"participations">({
    locale,
    namespace: "participations",
  });
  return emailSender.sendGroupOrganizerInvitation({
    email,
    inviteLink: `${env.NEXT_PUBLIC_BASE_URL}/group-organizer-invitations/${invitationId}#${secret}`,
    locale,
    content: {
      subject: t("groupOrganizer.invitation.mail.subject"),
      heading: t("groupOrganizer.invitation.mail.heading"),
      intro: t("groupOrganizer.invitation.mail.intro"),
      action: t("groupOrganizer.invitation.mail.action"),
      ignore: t("groupOrganizer.invitation.mail.ignore"),
      footer: {
        greeting: t("groupOrganizer.invitation.mail.footer.greeting"),
        subtitle: t("groupOrganizer.invitation.mail.footer.subtitle"),
        mission: t("groupOrganizer.invitation.mail.footer.mission"),
        erasmus: t("groupOrganizer.invitation.mail.footer.erasmus"),
        quote: t("groupOrganizer.invitation.mail.footer.quote"),
      },
    },
  });
}
