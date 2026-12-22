import React from "react";
import { Section } from "react-email";

import { EmailButton } from "../components/email-button";
import { EmailCode } from "../components/email-code";
import { EmailHeading } from "../components/email-heading";
import { EmailText } from "../components/email-text";
import { emailSpacing } from "../config/styles";
import { EmailLayout } from "./components/email-layout";

export function GroupOrganizerInvitation({
  baseUrl,
  inviteLink,
}: {
  baseUrl: string;
  inviteLink: string;
}) {
  return (
    <EmailLayout
      previewText="Your Group Organizer Invitation"
      websiteUrl={baseUrl}
    >
      <EmailHeading>Group Organizer Invitation</EmailHeading>
      <EmailText>
        You have been invited to coordinate one Project Partnership on Greendex.
        Sign in or create an account with this email address to accept before the
        invitation expires.
      </EmailText>
      <Section style={emailSpacing.section}>
        <EmailButton href={inviteLink}>
          Open Group Organizer Invitation
        </EmailButton>
      </Section>
      <EmailCode>{inviteLink}</EmailCode>
      <EmailText variant="muted">
        If you did not expect this invitation, you can ignore this email.
      </EmailText>
    </EmailLayout>
  );
}
