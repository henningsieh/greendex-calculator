// @vitest-environment node

import { ORGANIZATION_ROLES } from "@greendex/auth/permissions";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  sendParticipantInvitation: vi.fn().mockResolvedValue(undefined),
  sendGroupOrganizerInvitation: vi.fn().mockResolvedValue(undefined),
  sendOrganizationInvitation: vi.fn().mockResolvedValue(undefined),
  createServerAuth: vi.fn((config: unknown) => config),
}));
vi.mock("server-only", () => ({}));
vi.mock("@greendex/auth", async (importOriginal) => ({
  ...((await importOriginal()) as object),
  createServerAuth: mocks.createServerAuth,
}));
vi.mock("@greendex/i18n/server", async () => {
  const { createTranslator } = await import("@greendex/i18n/client");
  return {
    getTranslations: async ({
      locale,
      namespace,
    }: {
      locale: "de" | "en-GB";
      namespace: "participations";
    }) =>
      createTranslator({
        locale,
        namespace,
        messages: locale === "de" ? german : english,
      }),
  };
});
vi.mock("@greendex/email", () => ({
  createTransporter: vi.fn(() => ({})),
  createEmailSender: vi.fn(() => ({
    sendParticipantInvitation: mocks.sendParticipantInvitation,
    sendGroupOrganizerInvitation: mocks.sendGroupOrganizerInvitation,
    sendOrganizationInvitation: mocks.sendOrganizationInvitation,
  })),
}));

import { auth } from "@/lib/auth";
import {
  sendGroupOrganizerInvitation,
  sendParticipantInvitation,
} from "@/lib/email";
import german from "@/messages/de/participations.json";
import english from "@/messages/en-GB/participations.json";

type InvitationCallback = (data: {
  id: string;
  role: string;
  email: string;
  inviter: { user: { name: string } };
  organization: { name: string };
}) => Promise<void>;

const sendInvitationEmail = (
  auth as unknown as {
    organization: { sendInvitationEmail: InvitationCallback };
  }
).organization.sendInvitationEmail;

beforeEach(() => vi.clearAllMocks());

describe("Cost Tracker invitation email routing", () => {
  it.each([
    ["de", german],
    ["en-GB", english],
  ] as const)(
    "passes %s request copy to the Group Organizer mail sender without changing the link",
    async (locale, messages) => {
      await sendGroupOrganizerInvitation({
        email: "recipient@example.invalid",
        invitationId: "invitation-182",
        secret: "fixture",
        locale,
      });
      expect(mocks.sendGroupOrganizerInvitation).toHaveBeenCalledWith({
        email: "recipient@example.invalid",
        inviteLink: expect.stringMatching(
          /\/group-organizer-invitations\/invitation-182#fixture$/,
        ),
        locale,
        content: messages.participations.groupOrganizer.invitation.mail,
      });
    },
  );

  it("builds the Participant Invitation accept URL with the issued identity and secret", async () => {
    await sendParticipantInvitation({
      email: "recipient@example.com",
      invitationId: "invitation-182",
      secret: "secret-182",
    });
    expect(mocks.sendParticipantInvitation).toHaveBeenCalledWith({
      email: "recipient@example.com",
      inviteLink: expect.stringMatching(
        /\/participant-invitations\/invitation-182\?secret=secret-182$/,
      ),
    });
  });

  it("sends no Better Auth mail for the participant role and preserves Organization Invitations", async () => {
    const data = {
      id: "invitation-182",
      role: ORGANIZATION_ROLES.Participant,
      email: "recipient@example.com",
      inviter: { user: { name: "Host" } },
      organization: { name: "Host Organization" },
    };
    await sendInvitationEmail(data);
    expect(mocks.sendParticipantInvitation).not.toHaveBeenCalled();
    expect(mocks.sendOrganizationInvitation).not.toHaveBeenCalled();
    await sendInvitationEmail({
      ...data,
      role: ORGANIZATION_ROLES.OrganizationAdmin,
    });
    expect(mocks.sendOrganizationInvitation).toHaveBeenCalledWith(
      expect.objectContaining({
        email: data.email,
        organizationName: "Host Organization",
      }),
    );
  });
});
