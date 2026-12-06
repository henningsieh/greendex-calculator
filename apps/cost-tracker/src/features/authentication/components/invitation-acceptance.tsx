"use client";

import { useTranslations } from "@greendex/i18n/client";
import { useCallback, useEffect, useRef, useState } from "react";

import { destinationHref } from "@/app/paths";
import { ButtonLink } from "@/components/button-link";
import { useConfirmDialog } from "@/components/confirm-dialog";
import { EntityIcon } from "@/components/entity-icon";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { CheckInbox } from "@/features/authentication/components/check-inbox";
import { InvitationContext } from "@/features/authentication/components/invitation-context";
import { SelectOrganization } from "@/features/authentication/components/select-organization";
import { SignOutButton } from "@/features/authentication/components/sign-out-button";
import type {
  OnboardingDecision,
  OnboardingInput,
} from "@/features/authentication/types";
import { useRouter } from "@/lib/i18n/routing";
import { orpc } from "@/lib/orpc/orpc";

export function InvitationAcceptance({
  returnTo,
  setupRecovery,
  initialDecision,
  onAuthenticate,
  onDecision,
  onRejected,
}: {
  returnTo: string;
  setupRecovery?: OnboardingInput["setupRecovery"];
  initialDecision?: OnboardingDecision;
  onAuthenticate?: () => void;
  onDecision?: (decision: OnboardingDecision) => void;
  onRejected?: (organizationName: string) => void;
}) {
  const { confirm, dialog } = useConfirmDialog();
  const { replace } = useRouter();
  // next-intl recreates the router object; keep the callback identity stable.
  const replaceRef = useRef(replace);
  useEffect(() => {
    replaceRef.current = replace;
  }, [replace]);
  const t = useTranslations("onboarding");
  const [decision, setDecision] = useState(initialDecision);
  const [observedInitialDecision, setObservedInitialDecision] =
    useState(initialDecision);
  if (observedInitialDecision !== initialDecision) {
    setObservedInitialDecision(initialDecision);
    if (initialDecision) setDecision(initialDecision);
  }
  const [error, setError] = useState(false);
  const [pending, setPending] = useState(false);
  const [rejectedOrganization, setRejectedOrganization] = useState<string>();
  const heading = useRef<HTMLHeadingElement>(null);

  const notifyDecision = useCallback(
    (next: OnboardingDecision) => {
      onDecision?.(next);
      if (next.nextStep === "continue")
        replaceRef.current(destinationHref(next.availableActions[0].destination));
      if (next.nextStep === "authenticate") {
        onAuthenticate?.();
        const action = next.availableActions[0];
        replaceRef.current(
          `/${"entry" in action ? action.entry : "login"}${action.returnTo ? `?next=${encodeURIComponent(action.returnTo)}` : ""}`,
        );
      }
    },
    [onAuthenticate, onDecision],
  );

  const continueJourney = useCallback(
    (next: OnboardingDecision) => {
      setDecision(next);
      notifyDecision(next);
    },
    [notifyDecision],
  );

  useEffect(() => {
    let active = true;
    if (initialDecision) notifyDecision(initialDecision);
    else
      void orpc.authentication
        .onboardingNextStep({ returnTo, setupRecovery })
        .then((next) => {
          if (active) continueJourney(next);
        })
        .catch(() => {
          if (active) setError(true);
        });
    return () => {
      active = false;
    };
  }, [returnTo, setupRecovery, initialDecision, continueJourney, notifyDecision]);

  useEffect(() => {
    heading.current?.focus();
  }, [decision?.nextStep]);

  const currentReturnTo =
    decision?.nextStep === "resolve-invitation" ? decision.returnTo : returnTo;

  async function recheck() {
    setPending(true);
    setError(false);
    try {
      continueJourney(
        await orpc.authentication.onboardingNextStep({
          returnTo: currentReturnTo,
          setupRecovery,
        }),
      );
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }

  async function accept() {
    if (
      (decision?.nextStep !== "accept-invitation" &&
        decision?.nextStep !== "resolve-invitation") ||
      pending
    )
      return;
    setPending(true);
    setError(false);
    try {
      await orpc.organizations.acceptInvitation({
        invitationId: decision.availableActions[0].invitationId,
      });
    } catch {
      setError(true);
    }
    try {
      continueJourney(
        await orpc.authentication.onboardingNextStep({
          returnTo: currentReturnTo,
          setupRecovery,
        }),
      );
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }

  async function reject() {
    if (
      (decision?.nextStep !== "accept-invitation" &&
        decision?.nextStep !== "resolve-invitation") ||
      pending
    )
      return;
    if (
      !(await confirm({
        title: t("invitation.confirmReject.title"),
        description: t("invitation.confirmReject.description", {
          organization: decision.invitation.organization.name,
        }),
        confirmText: t("invitation.confirmReject.execute"),
        isDestructive: true,
      }))
    )
      return;
    setPending(true);
    setError(false);
    try {
      await orpc.organizations.rejectInvitation({
        invitationId: decision.invitation.invitationId,
      });
      const next = await orpc.authentication.onboardingNextStep({
        setupRecovery,
        returnTo:
          decision.nextStep === "resolve-invitation"
            ? decision.returnTo
            : undefined,
      });
      setRejectedOrganization(decision.invitation.organization.name);
      onRejected?.(decision.invitation.organization.name);
      setDecision(next);
      onDecision?.(next);
    } catch {
      setError(true);
      try {
        const next = await orpc.authentication.onboardingNextStep({
          returnTo: currentReturnTo,
          setupRecovery,
        });
        setDecision(next);
        onDecision?.(next);
      } catch {
        // Keep the last authoritative state until a successful retry.
      }
    } finally {
      setPending(false);
    }
  }

  if (decision?.nextStep === "verify-email")
    return <CheckInbox email={decision.email} decision={decision} />;
  if (decision?.nextStep === "select-organization")
    return (
      <InvitationOrganizationChoice
        decision={decision}
        rejectedOrganization={rejectedOrganization}
        recheck={recheck}
      />
    );

  return (
    <section
      aria-labelledby="invitation-heading"
      aria-busy={pending}
      data-onboarding-state={decision?.nextStep ?? "loading"}
    >
      {dialog}
      <h1
        id="invitation-heading"
        ref={heading}
        tabIndex={-1}
        className="text-3xl"
      >
        {t("invitation.heading")}
      </h1>
      {!decision && !error && <output>{t("invitation.checking")}</output>}
      {rejectedOrganization && (
        <output data-testid="invitation-rejected">
          {t("invitation.rejected", { organization: rejectedOrganization })}
        </output>
      )}
      {(decision?.nextStep === "accept-invitation" ||
        decision?.nextStep === "resolve-invitation") && (
        <InvitationActions
          decision={decision}
          pending={pending}
          accept={accept}
          reject={reject}
        />
      )}
      <InvitationNextSteps
        decision={decision}
        error={error}
        pending={pending}
        recheck={recheck}
      />
    </section>
  );
}

function InvitationActions({
  decision,
  pending,
  accept,
  reject,
}: {
  decision: Extract<
    OnboardingDecision,
    { nextStep: "accept-invitation" | "resolve-invitation" }
  >;
  pending: boolean;
  accept: () => Promise<void>;
  reject: () => Promise<void>;
}) {
  const t = useTranslations("onboarding");
  return (
    <>
      {decision?.nextStep === "resolve-invitation" && (
        <p className="mt-4" data-testid="organization-creation-blocked">
          {t("invitation.creationBlocked", {
            organization: decision.invitation.organization.name,
          })}
        </p>
      )}
      <div
        className="mt-4"
        data-testid="invitation-preview"
        data-organization-name={decision.invitation.organization.name}
      >
        <InvitationContext invitation={decision.invitation} step="accept" />
      </div>
      <Button
        data-testid="accept-organization-invitation"
        disabled={pending}
        onClick={accept}
        type="button"
      >
        {t(pending ? "invitation.joining" : "invitation.accept")}
      </Button>
      <Button
        className="mt-4"
        variant="outline"
        data-testid="reject-organization-invitation"
        disabled={pending}
        onClick={reject}
        type="button"
      >
        {pending ? t("invitation.confirmReject.pending") : t("invitation.reject")}
      </Button>
      <p className="mt-4">{t("invitation.options")}</p>
    </>
  );
}

function InvitationNextSteps({
  decision,
  error,
  pending,
  recheck,
}: {
  decision: OnboardingDecision | undefined;
  error: boolean;
  pending: boolean;
  recheck: () => Promise<void>;
}) {
  const t = useTranslations("onboarding");
  const router = useRouter();
  return (
    <>
      {(decision?.nextStep === "create-organization" ||
        decision?.nextStep === "continue") && (
        <ButtonLink
          href="/projects"
          icon={<EntityIcon entity="project" className="size-4" />}
          onClick={() => router.refresh()}
          testId="invitation-next-step"
        >
          {t("invitation.continue")}
        </ButtonLink>
      )}
      {decision?.nextStep === "invitation-recovery" && (
        <InvitationRecovery reason={decision.reason} />
      )}
      {error && (
        <p className="mt-4" role="alert" data-testid="invitation-error">
          {t("error.request")}
        </p>
      )}
      {(decision?.availableActions.some((action) => action.kind === "recheck") ||
        error) && (
        <Button
          data-testid="recheck-organization-invitation"
          className="mt-4 h-auto min-h-10 max-w-full text-center whitespace-normal"
          disabled={pending}
          onClick={recheck}
          type="button"
        >
          {t("invitation.recheck")}
        </Button>
      )}
      {decision?.nextStep === "invitation-recovery" &&
        decision.availableActions.map((action) =>
          action.kind === "authenticate" ? (
            <ButtonLink
              className="mt-4"
              key={action.kind}
              href={`/login?next=${encodeURIComponent(action.returnTo)}`}
              icon={<EntityIcon entity="account" className="size-4" />}
              testId="invitation-recovery-sign-in"
            >
              {t("auth.signIn")}
            </ButtonLink>
          ) : null,
        )}
      {decision?.availableActions.map((action) =>
        action.kind === "sign-out" ? (
          <div className="mt-4" key={action.kind}>
            <SignOutButton
              destination={
                "destination" in action
                  ? destinationHref(action.destination)
                  : undefined
              }
            />
          </div>
        ) : null,
      )}
      {decision?.nextStep === "invitation-recovery" && (
        <ButtonLink
          className="h-auto max-w-full whitespace-normal"
          href="/projects"
          icon={<EntityIcon entity="project" className="size-4" />}
          testId="invitation-current-access"
        >
          {t("invitation.continue")}
        </ButtonLink>
      )}
    </>
  );
}

function InvitationOrganizationChoice({
  decision,
  rejectedOrganization,
  recheck,
}: {
  decision: Extract<OnboardingDecision, { nextStep: "select-organization" }>;
  rejectedOrganization: string | undefined;
  recheck: () => Promise<void>;
}) {
  const t = useTranslations("onboarding");
  return (
    <div>
      {rejectedOrganization && (
        <output data-testid="invitation-rejected">
          {t("invitation.rejected", { organization: rejectedOrganization })}
        </output>
      )}
      <SelectOrganization
        organizations={decision.availableActions[0].organizations}
        onSelected={recheck}
        signOutDestination={
          "destination" in decision.availableActions[1]
            ? destinationHref(decision.availableActions[1].destination)
            : undefined
        }
      />
    </div>
  );
}

export function InvitationRecovery({ reason }: { reason: string }) {
  const t = useTranslations("onboarding");
  const guidance =
    reason === "STAFF_INVITATION_WRONG_EMAIL"
      ? "wrongEmail"
      : reason === "STAFF_INVITATION_EXPIRED"
        ? "expired"
        : reason === "STAFF_INVITATION_REJECTED"
          ? "rejected"
          : reason === "STAFF_INVITATION_WITHDRAWN"
            ? "withdrawn"
            : reason === "STAFF_INVITATION_ACCEPTED"
              ? "accepted"
              : reason === "STAFF_INVITATION_CLOSED"
                ? "closed"
                : "unavailable";
  return (
    <Alert className="mt-4" variant="info" data-invitation-recovery={reason}>
      <AlertTitle>{t("recovery.title")}</AlertTitle>
      <AlertDescription>
        <p
          data-testid="invitation-recovery-guidance"
          data-recovery-guidance={guidance}
        >
          {t(`recovery.${guidance}`)}
        </p>
        <p>{t("recovery.recheck")}</p>
      </AlertDescription>
    </Alert>
  );
}
