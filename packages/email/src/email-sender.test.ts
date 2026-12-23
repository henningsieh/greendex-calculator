import type { Transporter } from "nodemailer";
import { expect, it, vi } from "vitest";

import { createEmailSender } from "./email-sender";

it("uses caller-owned copy in the Group Organizer Invitation subject and template", async () => {
  const sendMail = vi.fn().mockResolvedValue({});
  const sender = createEmailSender({
    baseUrl: "https://greendex.example",
    sender: "sender@example.invalid",
    transporter: { sendMail } as unknown as Transporter,
  });
  const content = {
    subject: "Fixture subject",
    heading: "Fixture heading",
    intro: "Fixture instructions",
    action: "Fixture action",
    ignore: "Fixture disclaimer",
    footer: {
      greeting: "Fixture greeting",
      subtitle: "Fixture subtitle",
      mission: "Fixture mission",
      erasmus: "Fixture project",
      quote: "Fixture quote",
    },
  };
  const inviteLink =
    "https://greendex.example/group-organizer-invitations/example#fixture";
  await sender.sendGroupOrganizerInvitation({
    email: "recipient@example.invalid",
    inviteLink,
    locale: "de",
    content,
  });
  const message = sendMail.mock.lastCall?.[0];
  expect(message?.subject).toBe(content.subject);
  const { footer, ...invitation } = content;
  for (const value of [
    ...Object.values(invitation),
    ...Object.values(footer),
    inviteLink,
    'lang="de"',
  ]) {
    expect(message?.html.includes(value)).toBe(true);
  }
});
