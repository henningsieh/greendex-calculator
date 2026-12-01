"use client";

import { useTranslations } from "@greendex/i18n/client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Outputs } from "@/lib/orpc/router";

/** The list and mutations are scoped by the server's Partnership authorization, not client filtering. */
export function ParticipantInvitations({
  data,
  entryAccess,
  reissueInvitation,
  closeInvitation,
  entryDenial,
}: {
  data: Pick<Outputs["participations"]["listPartnership"], "invitations">;
  entryAccess: { permitted: boolean };
  reissueInvitation: { isPending: boolean; mutate: (email: string) => void };
  closeInvitation: { isPending: boolean; mutate: (id: string) => void };
  entryDenial: string | undefined;
}) {
  const t = useTranslations("participations");
  return (
    <section aria-labelledby="invitations-heading" className="space-y-4">
      <div className="space-y-1">
        <h2 id="invitations-heading" className="text-lg font-semibold">
          {t("invitations.title")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t("invitations.description")}
        </p>
      </div>
      <div>
        {data.invitations.length === 0 ? (
          <p>{t("invitations.empty")}</p>
        ) : (
          <ul className="divide-y">
            {data.invitations.map((invitation) => (
              <li
                className="flex min-w-0 flex-wrap items-center gap-3 py-3"
                key={invitation.invitationId}
                data-testid={`participant-invitation-${invitation.invitationId}`}
                data-invitation-status={invitation.status}
              >
                <span
                  id={`invitation-${invitation.invitationId}`}
                  className="min-w-0 wrap-anywhere"
                >
                  {invitation.email}
                </span>
                <Badge
                  variant="secondary"
                  role="status"
                  aria-labelledby={`invitation-status-${invitation.invitationId}`}
                  id={`invitation-status-${invitation.invitationId}`}
                >
                  {invitation.status === "pending" ||
                  invitation.status === "accepted" ||
                  invitation.status === "revoked"
                    ? t(`invitations.statuses.${invitation.status}`)
                    : t("invitations.statuses.unknown")}
                </Badge>
                {entryAccess.permitted && invitation.status === "pending" && (
                  <Button
                    aria-describedby={`invitation-${invitation.invitationId}`}
                    data-testid="reissue-participant-invitation"
                    type="button"
                    variant="outline"
                    disabled={
                      reissueInvitation.isPending || closeInvitation.isPending
                    }
                    onClick={() => reissueInvitation.mutate(invitation.email)}
                  >
                    {t("invitations.reissue")}
                  </Button>
                )}
                {entryAccess.permitted && invitation.status === "pending" && (
                  <Button
                    aria-describedby={`invitation-${invitation.invitationId}`}
                    data-testid={`close-participant-invitation-${invitation.invitationId}`}
                    type="button"
                    variant="outline"
                    disabled={
                      closeInvitation.isPending || reissueInvitation.isPending
                    }
                    onClick={() =>
                      closeInvitation.mutate(invitation.invitationId)
                    }
                  >
                    {t("invitations.close")}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-4 text-sm text-muted-foreground">
          {t("invitations.statusHint")}
        </p>
        {entryDenial && (
          <p className="mt-2 text-sm text-muted-foreground">{entryDenial}</p>
        )}
      </div>
    </section>
  );
}

export function ParticipantRegistrationLinks({
  data,
  entryAccess,
  closeLink,
  reopenLink,
  entryDenial,
  setEntryFeedback,
  children,
}: {
  data: Pick<Outputs["participations"]["listPartnership"], "registrationLinks">;
  entryAccess: { permitted: boolean };
  closeLink: { isPending: boolean; mutate: (id: string) => void };
  reopenLink: { isPending: boolean; mutate: (id: string) => void };
  entryDenial: string | undefined;
  setEntryFeedback: (value: undefined) => void;
  children?: React.ReactNode;
}) {
  const t = useTranslations("participations");
  return (
    <section aria-labelledby="registration-links-heading" className="space-y-4">
      <div className="space-y-1">
        <h2 id="registration-links-heading" className="text-lg font-semibold">
          {t("links.title")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("links.description")}</p>
      </div>
      <div className="space-y-4">
        {children}
        {data.registrationLinks.length === 0 ? (
          <p>{t("links.empty")}</p>
        ) : (
          <ul className="divide-y">
            {data.registrationLinks.map((link) => (
              <li
                data-link-open={String(link.enabled)}
                data-testid={`registration-link-${link.id}`}
                key={link.id}
                className="flex min-w-0 flex-wrap items-center gap-3 py-3"
              >
                <span id={`link-${link.id}`} className="min-w-0 wrap-anywhere">
                  {t("links.link")} {link.id}
                </span>
                <Badge variant="secondary">
                  {link.enabled ? t("links.open") : t("links.closed")}
                </Badge>
                {entryAccess.permitted && link.enabled && (
                  <Button
                    aria-describedby={`link-${link.id}`}
                    data-testid="close-registration-link"
                    type="button"
                    variant="outline"
                    disabled={closeLink.isPending || reopenLink.isPending}
                    onClick={() => closeLink.mutate(link.id)}
                  >
                    {t("links.close")}
                  </Button>
                )}
                {entryAccess.permitted && !link.enabled && (
                  <Button
                    aria-describedby={`link-${link.id}`}
                    data-testid="reopen-registration-link"
                    type="button"
                    variant="outline"
                    disabled={reopenLink.isPending || closeLink.isPending}
                    onClick={() => {
                      setEntryFeedback(undefined);
                      reopenLink.mutate(link.id);
                    }}
                  >
                    {t("links.reopen")}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {entryDenial && (
          <p className="mt-4 text-sm text-muted-foreground">{entryDenial}</p>
        )}
      </div>
    </section>
  );
}
