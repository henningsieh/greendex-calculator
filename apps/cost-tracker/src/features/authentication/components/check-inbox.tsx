"use client";

import { useTranslations } from "@greendex/i18n/client";
import { useEffect, useRef, useState } from "react";

import { destinationHref } from "@/app/paths";
import type { AppRoute } from "@/app/routes";
import { ButtonLink } from "@/components/button-link";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { InvitationContext } from "@/features/authentication/components/invitation-context";
import { SignOutButton } from "@/features/authentication/components/sign-out-button";
import type { OnboardingDecision } from "@/features/authentication/types";
import { authClient } from "@/lib/auth-client";
import { EntityIcon } from "@/ui-sdk/entity-icon";

type VerificationDecision = Extract<
  OnboardingDecision,
  { nextStep: "verify-email" }
>;

const RESEND_COOLDOWN_MS = 30_000;

type ResendAction = Extract<
  VerificationDecision["availableActions"][number],
  { kind: "resend-verification" }
>;

function ResendVerification({ action }: { action: ResendAction }) {
  const t = useTranslations("onboarding");
  const [result, setResult] = useState<"success" | "error" | null>(null);
  const [pending, setPending] = useState(false);
  const [cooldown, setCooldown] = useState(false);
  const inFlight = useRef(false);

  useEffect(() => {
    if (!cooldown) return;
    const timer = setTimeout(() => setCooldown(false), RESEND_COOLDOWN_MS);
    return () => clearTimeout(timer);
  }, [cooldown]);

  async function resend() {
    if (inFlight.current || cooldown) return;
    inFlight.current = true;
    setPending(true);
    setResult(null);
    try {
      const response = await authClient.sendVerificationEmail({
        email: action.email,
        callbackURL: action.callbackURL,
      });
      setResult(response.error ? "error" : "success");
    } catch {
      setResult("error");
    } finally {
      setCooldown(true);
      setPending(false);
      inFlight.current = false;
    }
  }

  return (
    <div className="mt-4">
      <Button
        type="button"
        data-testid="inbox-resend-verification"
        disabled={pending || cooldown}
        aria-busy={pending}
        onClick={() => void resend()}
      >
        {t(pending ? "inbox.resend.pending" : "inbox.resend.label")}
      </Button>
      <output data-testid="inbox-resend-result" data-result={result}>
        {result ? t(`inbox.resend.${result}`) : null}
      </output>
    </div>
  );
}

export function CheckInbox({
  email,
  decision,
  returnTo,
  signedIn = false,
}: {
  email: string;
  decision?: VerificationDecision;
  returnTo?: AppRoute;
  signedIn?: boolean;
}) {
  const t = useTranslations("onboarding");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  const invitation =
    decision?.entryContext === "organization-invitation"
      ? decision.invitation
      : undefined;

  return (
    <section
      className="w-full max-w-md"
      aria-labelledby="check-inbox-heading"
      data-onboarding-state="verify-email"
    >
      <h1
        className="mb-4 text-3xl"
        id="check-inbox-heading"
        ref={heading}
        tabIndex={-1}
      >
        {t("inbox.heading")}
      </h1>
      <Alert
        variant="info"
        emphasis="prominent"
        data-testid="auth-verification-message"
      >
        <AlertDescription>
          <p data-testid="verification-next-action">
            {t(invitation ? "inbox.invitationInstruction" : "inbox.instruction")}
          </p>
          {invitation && (
            <InvitationContext invitation={invitation} step="verify" />
          )}
          <p>
            {t.rich("inbox.address", {
              email,
              address: (chunks) => (
                <strong className="break-all" data-testid="verification-address">
                  {chunks}
                </strong>
              ),
            })}
          </p>
          <p>{t("inbox.spam")}</p>
        </AlertDescription>
      </Alert>
      {returnTo && (
        <>
          <ResendVerification
            action={{ kind: "resend-verification", email, callbackURL: returnTo }}
          />
          {signedIn ? (
            <SignOutButton destination={returnTo} />
          ) : (
            <ButtonLink
              className="mt-4"
              href={`/login?next=${encodeURIComponent(returnTo)}`}
              testId="inbox-sign-in"
            >
              {t("inbox.signIn")}
            </ButtonLink>
          )}
        </>
      )}
      {decision?.availableActions.map((action) =>
        action.kind === "authenticate" ? (
          <ButtonLink
            className="mt-4 h-auto max-w-full whitespace-normal"
            key={action.kind}
            href={`/login?next=${encodeURIComponent(action.returnTo ?? "")}`}
            icon={<EntityIcon entity="account" className="size-4" />}
            testId="inbox-sign-in"
          >
            {t("inbox.signIn")}
          </ButtonLink>
        ) : action.kind === "resend-verification" ? (
          <ResendVerification key={action.kind} action={action} />
        ) : action.kind === "sign-out" ? (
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
    </section>
  );
}
