import React from "react";
import { Section } from "react-email";

import { EmailButton } from "../components/email-button";
import { EmailCode } from "../components/email-code";
import { EmailHeading } from "../components/email-heading";
import { EmailText } from "../components/email-text";
import { emailSpacing } from "../config/styles";
import type { EmailFooterContent } from "./components/email-footer";
import { EmailLayout } from "./components/email-layout";

export type GroupOrganizerInvitationContent = {
  subject: string;
  heading: string;
  intro: string;
  action: string;
  ignore: string;
  footer: EmailFooterContent;
};

export function GroupOrganizerInvitation({
  baseUrl,
  inviteLink,
  locale,
  content,
}: {
  baseUrl: string;
  inviteLink: string;
  locale: string;
  content: GroupOrganizerInvitationContent;
}) {
  return (
    <EmailLayout
      previewText={content.subject}
      websiteUrl={baseUrl}
      locale={locale}
      footer={content.footer}
    >
      <EmailHeading>{content.heading}</EmailHeading>
      <EmailText>{content.intro}</EmailText>
      <Section style={emailSpacing.section}>
        <EmailButton href={inviteLink}>{content.action}</EmailButton>
      </Section>
      <EmailCode>{inviteLink}</EmailCode>
      <EmailText variant="muted">{content.ignore}</EmailText>
    </EmailLayout>
  );
}
