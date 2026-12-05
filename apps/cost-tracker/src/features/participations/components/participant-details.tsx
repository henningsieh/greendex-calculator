"use client";

import { ORGANIZATION_ROLES } from "@greendex/auth/permissions";
import {
  PROJECT_PARTICIPATION_CREATE,
  evaluateProjectScopeAccess,
} from "@greendex/auth/project-authorization";
import {
  EU_COUNTRY_CODES,
  type EUCountryCode,
} from "@greendex/config/eu-countries";
import { useTranslations } from "@greendex/i18n/client";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useState } from "react";

import { ArchivedActionExplanation } from "@/components/archived-action-explanation";
import { CountryValue } from "@/components/country-value";
import { ErrorPresentation } from "@/components/error-presentation/error-presentation";
import { EUCountrySelector } from "@/components/eu-country-selector";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { useOrganizationContextState } from "@/features/organizations/organization-switch";
import { participantEntryDenialMessage } from "@/features/participant-onboarding/hooks/use-participant-entry-access";
import { authClient } from "@/lib/auth-client";
import { orpc, orpcQuery } from "@/lib/orpc/orpc";

/** The single EU set a `country` may hold, shared with the server's input schema. */
function asCountry(value: string | null): EUCountryCode | "" {
  return EU_COUNTRY_CODES.find((code) => code === value) ?? "";
}

function countrySaveFailedFeedback(error: unknown) {
  return {
    title: "Unable to save country",
    description: <ErrorPresentation error={error} />,
  };
}

function CountryCorrection({
  partnershipId,
  participationId,
  displayName,
  country,
  archived,
  checking,
}: {
  partnershipId: string;
  participationId: string;
  displayName: string;
  country: string | null;
  archived: boolean;
  checking: boolean;
}) {
  const queryClient = useQueryClient();
  const t = useTranslations("participations.details");
  const [selected, setSelected] = useState<EUCountryCode | "">(
    asCountry(country),
  );
  const countrySavedFeedback = {
    title: "Country saved",
    description: `The corrected country is stored for ${displayName}.`,
    outcome: "country-saved",
  } as const;
  const [feedback, setFeedback] = useState<
    typeof countrySavedFeedback | ReturnType<typeof countrySaveFailedFeedback>
  >();
  const details = orpcQuery.participations.get.queryOptions({
    input: { partnershipId, id: participationId },
    meta: { costTrackerORPC: true },
  });
  const update = useMutation({
    mutationFn: () =>
      orpc.participations.update({
        partnershipId,
        id: participationId,
        country: selected || null,
      }),
    onSuccess: async () => {
      setFeedback(countrySavedFeedback);
      await queryClient.invalidateQueries({
        queryKey: details.queryKey,
      });
      await queryClient.invalidateQueries({
        queryKey: orpcQuery.participations.listPartnership.queryKey({
          input: { partnershipId },
        }),
      });
    },
    onError: (error) => setFeedback(countrySaveFailedFeedback(error)),
  });
  const disabled = checking || archived || update.isPending;
  return (
    <div
      aria-hidden={checking || undefined}
      className={checking ? "invisible space-y-4" : "space-y-4"}
      inert={checking}
    >
      <div className="space-y-2">
        <Label htmlFor="participation-country">
          {t("countryFor")} {displayName}
        </Label>
        <EUCountrySelector
          disabled={disabled}
          id="participation-country"
          optional
          onValueChange={(value) => {
            setFeedback(undefined);
            setSelected(value);
          }}
          value={selected}
        />
      </div>
      <Button
        data-testid="participation-country-save"
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          setFeedback(undefined);
          update.mutate();
        }}
        type="button"
        variant="outline"
      >
        {t("saveCountry")} {displayName}
      </Button>
      {archived && <ArchivedActionExplanation />}
      {feedback && (
        <Alert
          data-feedback-outcome={
            "outcome" in feedback ? feedback.outcome : undefined
          }
        >
          <AlertTitle>{feedback.title}</AlertTitle>
          <AlertDescription>{feedback.description}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}

function shouldReserveCountryCorrection(
  {
    ready,
    session,
    organization,
    switchBlocked,
  }: ReturnType<typeof useOrganizationContextState>,
  scope: { userId: string; partnerOrganizationId: string },
  permitted: boolean,
  { isError, isStale }: { isError: boolean; isStale: boolean },
) {
  // The details read already requires Partner coordination. Its fresh response
  // can size the form, but only the ready client decision can enable it.
  const sessionMatches = session.data
    ? session.data.user.id === scope.userId &&
      session.data.session?.activeOrganizationId === scope.partnerOrganizationId
    : session.isPending;
  const organizationMatches = organization.data
    ? permitted
    : organization.isPending;
  return (
    !ready &&
    !switchBlocked &&
    !isError &&
    !isStale &&
    !session.error &&
    !organization.error &&
    sessionMatches &&
    organizationMatches &&
    (session.isPending ||
      session.isRefetching ||
      organization.isPending ||
      organization.isRefetching)
  );
}

/**
 * One Project Participation, read and — for the Partner Organization only —
 * corrected here (ADR-0016). The page holds no role matrix: the shared
 * Project-scope policy decides whether the correction control renders, and the
 * procedure enforces the same decision again on every request.
 */
export function ParticipantDetails({
  partnershipId,
  participationId,
}: {
  partnershipId: string;
  participationId: string;
}) {
  const { data, isError, isStale } = useSuspenseQuery(
    orpcQuery.participations.get.queryOptions({
      input: { partnershipId, id: participationId },
      meta: { costTrackerORPC: true },
    }),
  );
  const organizationContext = useOrganizationContextState();
  const { ready, organization } = organizationContext;
  const { participation, correctionContext: scope } = data;
  const role = organization.data?.members.find(
    (member) => member.userId === scope.userId,
  )?.role;
  const correction = evaluateProjectScopeAccess({
    ...scope,
    role,
    activeOrganizationId: organization.data?.id,
    mayCreateParticipation: authClient.organization.checkRolePermission({
      role: role ?? ORGANIZATION_ROLES.Participant,
      permissions: PROJECT_PARTICIPATION_CREATE,
    }),
  });
  const decision =
    ready?.userId === scope.userId
      ? correction
      : ({ permitted: false, reason: "MISSING_ACTIVE_ORGANIZATION" } as const);
  const denial = participantEntryDenialMessage(decision);
  const checking = shouldReserveCountryCorrection(
    organizationContext,
    scope,
    correction.permitted,
    { isError, isStale },
  );
  const t = useTranslations("participations.details");
  return (
    <section
      className="space-y-6"
      aria-label={t("label")}
      data-testid="participant-details"
    >
      <Card>
        <CardHeader>
          <CardTitle>{participation.displayName}</CardTitle>
          <CardDescription>
            {t("participation")} {participation.id}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          <p>{participation.email ?? t("noEmail")}</p>
          <p className="flex flex-wrap items-center gap-3 text-sm">
            <span>{t("country")}</span>
            <Badge variant="secondary">
              <CountryValue code={participation.country} fallback={t("notSet")} />
            </Badge>
          </p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("correctCountry")}</CardTitle>
          <CardDescription>{t("correctCountryDescription")}</CardDescription>
        </CardHeader>
        <CardContent>
          {decision.permitted || checking ? (
            <CountryCorrection
              key={checking ? "checking" : "permitted"}
              partnershipId={partnershipId}
              participationId={participation.id}
              displayName={participation.displayName}
              country={participation.country}
              archived={data.projectArchived}
              checking={checking}
            />
          ) : (
            <p className="text-sm text-muted-foreground">
              {denial ?? t("cannotCorrect")}
            </p>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
