"use client";

import { useTranslations } from "@greendex/i18n/client";
import { useEffect, useState } from "react";

import { partnershipParticipationsPath } from "@/app/paths";
import type { AppRoute } from "@/app/routes";
import { CheckInbox } from "@/features/authentication/components/check-inbox";
import { SignOutButton } from "@/features/authentication/components/sign-out-button";
import { authClient } from "@/lib/auth-client";
import { Link, useRouter } from "@/lib/i18n/routing";
import { getORPCErrorPresentation } from "@/lib/orpc/error-message";
import { orpc } from "@/lib/orpc/orpc";
import type { Outputs } from "@/lib/orpc/router";
import { useApiErrorText } from "@/lib/orpc/use-api-error-text";
import { ListButton } from "@/ui-sdk/list-controls";

const storageKey = "greendex.group-organizer-invitation";
const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
const linkSecret = /^[A-Za-z0-9_-]{43}$/;

type Result = Outputs["groupOrganizerInvitations"]["accept"];

function readInvitationSecret(invitationId: string): string | null {
  const candidate = window.location.hash.slice(1);
  try {
    if (linkSecret.test(candidate)) {
      // A verification email can open a different tab; the safe callback carries only the id.
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          invitationId,
          secret: candidate,
          removeAfter: Date.now() + sevenDaysMs,
        }),
      );
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname + window.location.search,
      );
      return candidate;
    }
    const stored: unknown = JSON.parse(
      localStorage.getItem(storageKey) ?? "null",
    );
    if (
      !stored ||
      typeof stored !== "object" ||
      !("removeAfter" in stored) ||
      typeof stored.removeAfter !== "number" ||
      stored.removeAfter <= Date.now()
    ) {
      localStorage.removeItem(storageKey);
      return null;
    }
    return "invitationId" in stored &&
      stored.invitationId === invitationId &&
      "secret" in stored &&
      typeof stored.secret === "string" &&
      linkSecret.test(stored.secret)
      ? stored.secret
      : null;
  } catch {
    // When storage is unavailable, an already signed-in recipient can still accept directly.
    return linkSecret.test(candidate) ? candidate : null;
  }
}

export function GroupOrganizerInvitationAcceptance({
  invitationId,
  returnTo,
  account,
}: {
  invitationId: string;
  returnTo: AppRoute;
  account: { email: string; emailVerified: boolean } | null;
}) {
  const t = useTranslations("participations");
  const apiError = useApiErrorText();
  const router = useRouter();
  const [secret, setSecret] = useState<string | null | undefined>(undefined);
  const [accepted, setAccepted] = useState<Result | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<{ reason: string; message: string } | null>(
    null,
  );

  useEffect(() => {
    function load() {
      setSecret(readInvitationSecret(invitationId));
    }
    load();
    window.addEventListener("hashchange", load);
    return () => window.removeEventListener("hashchange", load);
  }, [invitationId]);

  async function accept() {
    if (!secret || pending) return;
    setPending(true);
    setError(null);
    try {
      const result = await orpc.groupOrganizerInvitations.accept({
        invitationId,
        secret,
      });
      setAccepted(result);
      try {
        localStorage.removeItem(storageKey);
      } catch {
        /* Storage is optional for direct acceptance. */
      }
    } catch (failure) {
      setError({
        reason: getORPCErrorPresentation(failure).key,
        message: apiError(failure),
      });
    } finally {
      setPending(false);
    }
  }

  async function openPartnership() {
    if (!accepted || pending) return;
    setPending(true);
    setError(null);
    try {
      const response = await authClient.organization.setActive({
        organizationId: accepted.organizationId,
      });
      if (!response.error) {
        router.replace(partnershipParticipationsPath(accepted.partnershipId));
        return;
      }
      setError({
        reason: "active-organization",
        message: t("groupOrganizer.invitation.continueFailed"),
      });
    } catch {
      setError({
        reason: "active-organization",
        message: t("groupOrganizer.invitation.continueFailed"),
      });
    } finally {
      setPending(false);
    }
  }

  if (account && !account.emailVerified && secret)
    return <CheckInbox email={account.email} returnTo={returnTo} signedIn />;

  return (
    <section
      className="space-y-4"
      aria-labelledby="group-organizer-invitation-heading"
    >
      <h1 id="group-organizer-invitation-heading" className="text-3xl">
        {t("groupOrganizer.invitation.title")}
      </h1>
      {accepted ? (
        <>
          <output data-testid="group-organizer-invitation-accepted">
            {t("groupOrganizer.invitation.accepted")}
          </output>
          <ListButton
            className="block border-border"
            disabled={pending}
            onClick={() => void openPartnership()}
          >
            {t("groupOrganizer.invitation.continue")}
          </ListButton>
        </>
      ) : secret === null ? (
        <p data-testid="group-organizer-invitation-missing-link">
          {t("groupOrganizer.invitation.originalLink")}
        </p>
      ) : secret ? (
        <>
          <p>{t("groupOrganizer.invitation.intro")}</p>
          {account ? (
            <div className="flex flex-wrap items-center gap-3">
              <ListButton
                className="border-border"
                data-testid="accept-group-organizer-invitation"
                disabled={pending}
                onClick={() => void accept()}
              >
                {t("groupOrganizer.invitation.accept")}
              </ListButton>
              <SignOutButton destination={returnTo} />
            </div>
          ) : (
            <div className="flex flex-wrap gap-4">
              <Link
                className="link-prose"
                data-testid="group-organizer-sign-in"
                href={`/login?next=${encodeURIComponent(returnTo)}`}
              >
                {t("groupOrganizer.invitation.signIn")}
              </Link>
              <Link
                className="link-prose"
                href={`/register?next=${encodeURIComponent(returnTo)}`}
              >
                {t("groupOrganizer.invitation.register")}
              </Link>
            </div>
          )}
        </>
      ) : null}
      {error && (
        <p
          role="alert"
          data-testid="group-organizer-invitation-error"
          data-reason={error.reason}
        >
          {error.message}
        </p>
      )}
    </section>
  );
}
