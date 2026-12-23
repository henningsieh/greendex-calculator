export const messageDomains = [
  "apiErrors",
  "claims",
  "common",
  "onboarding",
  "organizations",
  "participations",
  "partnerships",
  "projects",
  "settings",
  "shell",
] as const;

export type MessageDomain = (typeof messageDomains)[number];

export const messageBundleRoutes = [
  ["features/authentication/", "onboarding"],
  ["features/breadcrumbs/", "shell"],
  ["features/participant-onboarding/", "participations"],
  ["features/user-settings/", "settings"],
  ["features/claims/", "claims"],
  ["features/organizations/", "organizations"],
  [
    "features/participations/components/participation-project-header.tsx",
    "projects",
  ],
  ["features/participations/", "participations"],
  [
    "features/partnerships/components/group-organizer-invitation-acceptance.tsx",
    "participations",
  ],
  ["features/partnerships/", "partnerships"],
  ["features/dashboard/", "projects"],
  ["features/projects/", "projects"],
  ["components/archived-action-explanation.tsx", "projects"],
  ["components/confirm-dialog.tsx", "common"],
  ["features/shell/components/confirmation-provider.tsx", "common"],
  ["components/reason-field-error.tsx", "common"],
  ["lib/orpc/use-api-error-text.ts", "apiErrors"],
  ["lib/email.ts", "participations"],
  ["lib/orpc/error-presentation.tsx", "apiErrors"],
  ["components/", "shell"],
  ["ui-sdk/", "shell"],
  ["features/shell/", "shell"],
  ["app/(spa)/app/@panel/projects/", "projects"],
  ["app/(spa)/app/@context/projects/", "projects"],
  ["app/(spa)/app/projects/", "projects"],
  ["app/(spa)/app/", "shell"],
  ["app/(protected)/projects/[id]/participants/", "participations"],
  [
    "app/(protected)/partnerships/[partnershipId]/participations/",
    "participations",
  ],
  ["app/(protected)/partnerships/[partnershipId]/claim/", "claims"],
  ["app/(protected)/claims/", "claims"],
  ["app/(protected)/access-denied/page.tsx", "shell"],
  // The shell owns the header breadcrumb slots and their copy.
  ["app/(protected)/@breadcrumb/", "shell"],
  ["app/(protected)/partnerships/[partnershipId]/", "partnerships"],
  ["app/(protected)/organization/", "organizations"],
  ["app/(protected)/partners/", "partnerships"],
  ["app/(spa)/", "projects"],
  ["app/(protected)/projects/", "projects"],
  ["app/(protected)/user-settings/", "settings"],
  ["app/(auth)/", "onboarding"],
  ["app/(setup)/group-organizer-invitations/", "participations"],
  ["app/(setup)/setup-links/", "partnerships"],
  ["app/(setup)/participant/", "participations"],
  ["app/(setup)/participant-invitations/", "participations"],
  ["app/(setup)/participant-links/", "participations"],
  ["app/(setup)/", "onboarding"],
  ["app/design-system/", "shell"],
  ["app/page.tsx", "shell"],
] as const satisfies readonly (readonly [string, MessageDomain])[];

/**
 * App Router sources may sit under the `[locale]` segment; domain ownership is
 * defined on the routing tree below it, so strip the prefix before matching.
 */
export function getMessageDomain(sourcePath: string): MessageDomain | undefined {
  const normalized = sourcePath.replace(/^app\/\[locale\]\//, "app/");
  return messageBundleRoutes.find(([prefix]) =>
    normalized.startsWith(prefix),
  )?.[1];
}
