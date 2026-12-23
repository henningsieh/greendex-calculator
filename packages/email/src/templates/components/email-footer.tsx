import React from "react";
import { Hr, Section, Text } from "react-email";

import { emailColors, emailSpacing } from "../../config/styles";

const footerStyles = {
  greeting: {
    color: "#9ca3af",
    fontSize: "13px",
    lineHeight: "1.4",
    margin: "0 0 24px 0",
  },
  brand: {
    color: emailColors.light.foreground,
    fontSize: "22px",
    fontWeight: "600",
    lineHeight: "1.2",
    margin: "0 0 4px 0",
    letterSpacing: "-0.3px",
  },
  subtitle: {
    color: "#6b7280",
    fontSize: "14px",
    lineHeight: "1.4",
    margin: "0 0 32px 0",
  },
  mission: {
    color: "#4b5563",
    fontSize: "14px",
    lineHeight: "1.6",
    margin: "0 0 28px 0",
  },
  erasmus: {
    color: "#9ca3af",
    fontSize: "12px",
    lineHeight: "1.4",
    margin: "0 0 28px 0",
  },
  contact: {
    color: "#6b7280",
    fontSize: "13px",
    lineHeight: "2",
    margin: "0 0 28px 0",
  },
  contactLink: {
    color: "#6b7280",
    textDecoration: "none",
  },
  contactLinkAccent: {
    color: emailColors.light.accent,
    textDecoration: "none",
  },
  quote: {
    color: "#9ca3af",
    fontSize: "13px",
    fontStyle: "italic",
    lineHeight: "1.5",
    margin: "0",
  },
} as const;

export type EmailFooterContent = {
  greeting: string;
  subtitle: string;
  mission: string;
  erasmus: string;
  quote: string;
};

const defaultContent: EmailFooterContent = {
  greeting: "Best regards,",
  subtitle: "Carbon Footprint & Sustainability Awareness Initiative",
  mission:
    "🌱 Helping communities calculate and offset carbon footprints through tree planting and education",
  erasmus: "Erasmus+ Strategic Partnership Project",
  quote: '"Empowering sustainable habits and greener mobility."',
};

interface EmailFooterProps {
  websiteUrl: string;
  content?: EmailFooterContent;
}

export function EmailFooter({
  websiteUrl,
  content = defaultContent,
}: EmailFooterProps) {
  const websiteHost = new URL(websiteUrl).host;

  return (
    <>
      <Hr className="email-hr" style={emailSpacing.hr} />
      <Section>
        <Text style={footerStyles.greeting}>{content.greeting}</Text>
        <Text style={footerStyles.brand}>Greendex</Text>
        <Text style={footerStyles.subtitle}>{content.subtitle}</Text>
        <Text style={footerStyles.mission}>{content.mission}</Text>
        <Text style={footerStyles.erasmus}>{content.erasmus}</Text>
        <Text style={footerStyles.contact}>
          <a href="mailto:info@greendex.world" style={footerStyles.contactLink}>
            info@greendex.world
          </a>
          {" · "}
          <a href={websiteUrl} style={footerStyles.contactLinkAccent}>
            {websiteHost}
          </a>
        </Text>
        <Text style={footerStyles.quote}>{content.quote}</Text>
      </Section>
    </>
  );
}
