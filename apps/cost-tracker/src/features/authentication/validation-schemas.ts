import { organization as organizationTable } from "@greendex/database/schema";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

import { OrganizationWriteFieldsSchema } from "@/features/organizations/validation-schemas";
import { EditNameSchema } from "@/features/user-settings/validation-schemas";
import { ErrorReasonSchema } from "@/lib/orpc/error-contract";

const organizationColumns = createInsertSchema(organizationTable);

export const CreateOrganizationInputSchema = OrganizationWriteFieldsSchema.extend(
  {
    slug: organizationColumns.shape.slug.trim().min(2).max(120),
  },
);

export const SignInInputSchema = z.object({
  email: z.email(),
  password: z.string().min(8),
});

export const SignUpInputSchema = SignInInputSchema.extend({
  name: EditNameSchema.shape.name,
  returnTo: z.string().optional(),
});

export const GoogleSignInInputSchema = z.object({
  returnTo: z.string().optional(),
});

export const OptionalGoogleSignInInputSchema = GoogleSignInInputSchema.optional();

const identifier = z.string().min(1).max(128);
export const organization = z
  .object({ id: identifier, name: z.string() })
  .strict();
const organizations = z.array(organization);
const entryContext = z.enum([
  "direct",
  "organization-invitation",
  "partner-setup",
]);
const otherEntryContext = z.enum(["direct", "partner-setup"]);
export const InvitationDestinationSchema = z
  .string()
  .regex(/^\/accept-invitation\/[a-zA-Z0-9_-]{1,128}$/);
export const invitationIdentity = z
  .object({ invitationId: identifier, organization })
  .strict();
const authEntry = z.enum(["register", "login"]);
const invitationAuthenticate = z
  .object({
    kind: z.literal("authenticate"),
    entry: authEntry,
    returnTo: InvitationDestinationSchema,
  })
  .strict();
const invitationSignOut = z
  .object({ kind: z.literal("sign-out"), destination: z.string() })
  .strict();
const resendVerification = z
  .object({
    kind: z.literal("resend-verification"),
    email: z.email(),
    callbackURL: InvitationDestinationSchema,
  })
  .strict();
const signOut = z.object({ kind: z.literal("sign-out") }).strict();
const create = z.object({ kind: z.literal("create-organization") }).strict();
const chooseOwned = z
  .object({ kind: z.literal("choose-owned-organization"), organizations })
  .strict();
const recheck = z.object({ kind: z.literal("recheck") }).strict();

export const OnboardingInputSchema = z
  .object({
    returnTo: z.string().max(2048).optional(),
    authEntry: authEntry.optional(),
    setupRecovery: z
      .discriminatedUnion("phase", [
        z.object({ phase: z.literal("creating") }).strict(),
        z
          .object({
            phase: z.enum(["created", "selected"]),
            organizationId: identifier,
          })
          .strict(),
      ])
      .optional(),
  })
  .strict();

export const OnboardingDecisionSchema = z.union([
  z
    .object({
      entryContext: otherEntryContext,
      nextStep: z.literal("resolve-invitation"),
      invitation: invitationIdentity,
      returnTo: z.string(),
      availableActions: z.tuple([
        z
          .object({
            kind: z.literal("accept-invitation"),
            invitationId: identifier,
          })
          .strict(),
        z
          .object({
            kind: z.literal("reject-invitation"),
            invitationId: identifier,
          })
          .strict(),
        recheck,
        signOut,
      ]),
    })
    .strict(),

  z
    .object({
      entryContext: z.literal("organization-invitation"),
      nextStep: z.literal("authenticate"),
      invitation: invitationIdentity.nullable(),
      availableActions: z.tuple([
        invitationAuthenticate,
        invitationAuthenticate,
        z
          .object({
            kind: z.literal("google"),
            returnTo: InvitationDestinationSchema,
          })
          .strict(),
      ]),
    })
    .strict(),
  z
    .object({
      entryContext: z.literal("organization-invitation"),
      nextStep: z.literal("verify-email"),
      invitation: invitationIdentity,
      email: z.email(),
      availableActions: z.union([
        z.tuple([invitationSignOut, resendVerification]),
        z.tuple([invitationAuthenticate, resendVerification]),
      ]),
    })
    .strict(),
  z
    .object({
      entryContext: otherEntryContext,
      nextStep: z.literal("authenticate"),
      availableActions: z.tuple([
        z
          .object({
            kind: z.literal("authenticate"),
            returnTo: z.string().optional(),
          })
          .strict(),
      ]),
    })
    .strict(),
  z
    .object({
      entryContext: otherEntryContext,
      nextStep: z.literal("verify-email"),
      email: z.email(),
      availableActions: z.tuple([signOut]),
    })
    .strict(),
  z
    .object({
      entryContext: z.literal("direct"),
      nextStep: z.literal("create-organization"),
      availableActions: z.tuple([create, signOut]),
    })
    .strict(),
  z
    .object({
      entryContext,
      nextStep: z.literal("select-organization"),
      availableActions: z.tuple([
        z
          .object({ kind: z.literal("select-organization"), organizations })
          .strict(),
        z.union([signOut, invitationSignOut]),
      ]),
    })
    .strict(),
  z
    .object({
      entryContext,
      nextStep: z.literal("continue"),
      availableActions: z.tuple([
        z
          .object({ kind: z.literal("continue"), destination: z.string().min(1) })
          .strict(),
      ]),
    })
    .strict(),
  z
    .object({
      entryContext: z.literal("organization-invitation"),
      nextStep: z.literal("accept-invitation"),
      invitation: invitationIdentity,
      availableActions: z.tuple([
        z
          .object({
            kind: z.literal("accept-invitation"),
            invitationId: identifier,
          })
          .strict(),
        invitationSignOut,
      ]),
    })
    .strict(),
  z
    .object({
      entryContext: z.literal("organization-invitation"),
      nextStep: z.literal("invitation-recovery"),
      reason: ErrorReasonSchema,
      returnTo: z.string(),
      availableActions: z.union([
        z.tuple([recheck]),
        z.tuple([invitationAuthenticate, recheck]),
        z.tuple([invitationSignOut, recheck]),
      ]),
    })
    .strict(),
  z
    .object({
      entryContext: z.literal("partner-setup"),
      nextStep: z.literal("choose-organization"),
      availableActions: z.union([
        z.tuple([create, signOut]),
        z.tuple([chooseOwned, signOut]),
        z.tuple([create, chooseOwned, signOut]),
      ]),
    })
    .strict(),
  z
    .object({
      entryContext: z.literal("partner-setup"),
      nextStep: z.literal("bind-partnership"),
      availableActions: z.tuple([
        z
          .object({
            kind: z.literal("bind-partnership"),
            organizationId: identifier,
          })
          .strict(),
        signOut,
      ]),
    })
    .strict(),
  z
    .object({
      entryContext: z.literal("partner-setup"),
      nextStep: z.literal("setup-recovery"),
      reason: ErrorReasonSchema,
      availableActions: z.tuple([signOut, recheck]),
    })
    .strict(),
]);
