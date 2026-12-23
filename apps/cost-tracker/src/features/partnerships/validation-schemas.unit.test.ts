import { projectPartnerOrganizationsTable } from "@greendex/database/schema";
import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";

import {
  AssignProjectPartnershipInputSchema,
  GroupOrganizerInvitationIssueInputSchema,
  GroupOrganizerInvitationResendInputSchema,
  ProjectPartnershipIdSchema,
  SetupLinkIdSchema,
  CreateSetupLinkInputSchema,
  SetupLinkEmailSchema,
  RemoveProjectPartnershipInputSchema,
  RemoveProjectPartnershipResultSchema,
} from "@/features/partnerships/validation-schemas";
import { ProjectDetailInputSchema } from "@/features/projects/validation-schemas";

type ProjectPartnershipInsert =
  typeof projectPartnerOrganizationsTable.$inferInsert;
type ProjectPartnershipSelect =
  typeof projectPartnerOrganizationsTable.$inferSelect;
type AssignProjectPartnershipInput = z.infer<
  typeof AssignProjectPartnershipInputSchema
>;
type RemoveProjectPartnershipInput = z.infer<
  typeof RemoveProjectPartnershipInputSchema
>;

describe("Project Partnership persisted form schemas", () => {
  it("validates setup-link emails without trimming emails", () => {
    expect(SetupLinkEmailSchema.parse("User@Example.com")).toBe(
      "user@example.com",
    );
    expect(SetupLinkEmailSchema.safeParse(" User@Example.com ").success).toBe(
      false,
    );
  });

  it.each([
    [{ projectId: "project", recipientEmail: "" }, "emailRequired"],
    [{ projectId: "project", recipientEmail: "bad" }, "emailInvalid"],
    [{ projectId: "  ", recipientEmail: "a@b.com" }, "projectIdRequired"],
    [
      { projectId: "x".repeat(129), recipientEmail: "a@b.com" },
      "projectIdTooLong",
    ],
  ])("emits semantic validation IDs", (input, id) => {
    const result = CreateSetupLinkInputSchema.safeParse(input);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0]?.message).toBe(id);
  });

  it.each([
    ["project-1", "project-1"],
    ["  clh3am3gl0000qzrmn831i7rn  ", "clh3am3gl0000qzrmn831i7rn"],
    ["  " + "a".repeat(128) + "  ", "a".repeat(128)],
  ])("normalizes Project IDs across inputs", (projectId, expected) => {
    expect(ProjectDetailInputSchema.parse({ projectId }).projectId).toBe(
      expected,
    );
    expect(
      AssignProjectPartnershipInputSchema.parse({
        projectId,
        organizationId: "org",
      }).projectId,
    ).toBe(expected);
    expect(
      CreateSetupLinkInputSchema.parse({
        projectId,
        recipientEmail: "User@Example.com",
      }),
    ).toEqual({ projectId: expected, recipientEmail: "user@example.com" });
  });

  it.each([
    undefined,
    12,
    "",
    "   ",
    "a".repeat(129),
    "  " + "a".repeat(129) + "  ",
  ])("rejects invalid Project IDs across inputs", (projectId) => {
    expect(ProjectDetailInputSchema.safeParse({ projectId }).success).toBe(false);
    expect(
      AssignProjectPartnershipInputSchema.safeParse({
        projectId,
        organizationId: "org",
      }).success,
    ).toBe(false);
    expect(
      CreateSetupLinkInputSchema.safeParse({
        projectId,
        recipientEmail: "user@example.com",
      }).success,
    ).toBe(false);
  });

  it.each(["invalid", " user@example.com "])(
    "rejects invalid setup-link email",
    (recipientEmail) => {
      expect(
        CreateSetupLinkInputSchema.safeParse({
          projectId: "project-1",
          recipientEmail,
        }).success,
      ).toBe(false);
    },
  );

  it.each([
    ["  ", "organizationIdRequired"],
    ["x".repeat(129), "organizationIdTooLong"],
  ])("validates organization ID %s", (organizationId, id) => {
    const result = AssignProjectPartnershipInputSchema.safeParse({
      projectId: "project",
      organizationId,
    });
    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error.issues[0]).toMatchObject({
        path: ["organizationId"],
        message: id,
      });
  });

  it("keeps assignment aligned with the Project Partnership table insert fields", () => {
    expectTypeOf<AssignProjectPartnershipInput>().toEqualTypeOf<
      Pick<ProjectPartnershipInsert, "projectId" | "organizationId">
    >();

    expect(
      AssignProjectPartnershipInputSchema.parse({
        projectId: " project-id ",
        organizationId: " organization-id ",
        id: "server-generated-id",
        createdAt: new Date(),
      }),
    ).toEqual({
      projectId: "project-id",
      organizationId: "organization-id",
    });
  });

  it("keeps removal aligned with the persisted Project Partnership ID", () => {
    expectTypeOf<RemoveProjectPartnershipInput>().toEqualTypeOf<
      Pick<ProjectPartnershipSelect, "id">
    >();

    expect(
      RemoveProjectPartnershipInputSchema.parse({ id: " partnership-id " }),
    ).toEqual({
      id: "partnership-id",
    });
    expect(
      RemoveProjectPartnershipInputSchema.safeParse({ id: "a".repeat(129) })
        .success,
    ).toBe(false);
  });
});

describe("Project Partnership removal output", () => {
  it.each(["  id  ", "", "   ", "a".repeat(129)])(
    "preserves the returned identifier %s",
    (id) => {
      expect(
        RemoveProjectPartnershipResultSchema.parse({ id, removed: true }),
      ).toEqual({
        id,
        removed: true,
      });
    },
  );
});

describe("ProjectPartnershipIdSchema", () => {
  it("trims identifiers before validating their length", () => {
    expect(ProjectPartnershipIdSchema.parse("  id  ")).toBe("id");
    expect(ProjectPartnershipIdSchema.parse("a".repeat(128))).toBe(
      "a".repeat(128),
    );
    expect(ProjectPartnershipIdSchema.parse("  " + "a".repeat(128) + "  ")).toBe(
      "a".repeat(128),
    );
  });

  it.each(["", "   ", "a".repeat(129), "  " + "a".repeat(129) + "  "])(
    "rejects invalid identifier %s",
    (value) => {
      expect(ProjectPartnershipIdSchema.safeParse(value).success).toBe(false);
    },
  );
});

describe("SetupLinkIdSchema", () => {
  it("trims identifiers before validating their length", () => {
    expect(SetupLinkIdSchema.parse("  id  ")).toBe("id");
    expect(SetupLinkIdSchema.parse("a".repeat(128))).toBe("a".repeat(128));
    expect(SetupLinkIdSchema.parse("  " + "a".repeat(128) + "  ")).toBe(
      "a".repeat(128),
    );
  });

  it.each(["", "   ", "a".repeat(129), "  " + "a".repeat(129) + "  "])(
    "rejects invalid identifier %s",
    (value) => {
      expect(SetupLinkIdSchema.safeParse(value).success).toBe(false);
    },
  );
});

describe("Group Organizer Invitation delivery input", () => {
  it("normalizes the email before applying the existing delivery bound", () => {
    const domain = `${"b".repeat(63)}.${"c".repeat(63)}.${"d".repeat(58)}.de`;
    const email = `${"A".repeat(64)}@${domain}`;
    const input = { partnershipId: "partnership", locale: "de" };
    expect(
      GroupOrganizerInvitationIssueInputSchema.parse({
        ...input,
        email: ` ${email} `,
      }).email,
    ).toBe(email.toLowerCase());
    expect(
      GroupOrganizerInvitationIssueInputSchema.safeParse({
        ...input,
        email: `A${email}`,
      }).success,
    ).toBe(false);
  });

  it("refuses an unsupported delivery locale for issue and resend", () => {
    expect(
      GroupOrganizerInvitationIssueInputSchema.safeParse({
        partnershipId: "partnership",
        email: "a@example.invalid",
        locale: "en",
      }).success,
    ).toBe(false);
    expect(
      GroupOrganizerInvitationResendInputSchema.safeParse({
        invitationId: "invitation",
        locale: "en",
      }).success,
    ).toBe(false);
  });
});
