import type { user } from "@greendex/database/schema";
import type { z } from "zod";

import type {
  invitationIdentity,
  OnboardingDecisionSchema,
  OnboardingInputSchema,
  organization,
} from "@/features/authentication/validation-schemas";

export type UserSummary = Pick<typeof user.$inferSelect, "email" | "name">;

export type {
  OnboardingFacts,
  ValidatedOnboardingEntry,
} from "@/features/authentication/onboarding-decision";

export type OnboardingDecision = z.infer<typeof OnboardingDecisionSchema>;

export type OnboardingOrganization = z.infer<typeof organization>;

export type OnboardingInput = z.infer<typeof OnboardingInputSchema>;

export type OnboardingInvitationIdentity = z.infer<typeof invitationIdentity>;
