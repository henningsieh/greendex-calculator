"use client";

import { useTranslations } from "@greendex/i18n/client";
import { useDateFormat } from "@greendex/i18n/datetime/client";
import { useState } from "react";

import { LoadError } from "@/features/participations/components/spa/panel-controls";
import { ListButton } from "@/ui-sdk/list-controls";
import { StatusPill } from "@/ui-sdk/status-pill";

import { invitationStatus } from "./invitation-status";
import { usePartnerInvitations } from "./partners-data";
import { usePartnersPanel } from "./partners-panel-context";
import { partnersMainClass, PartnersRowsSkeleton } from "./partners-skeleton";

const statuses = ["open", "used", "expired", "closed"] as const;
type Status = (typeof statuses)[number];

export function PartnersInbox({
  activeOrganizationId,
}: {
  activeOrganizationId: string;
}) {
  const t = useTranslations("partnerships");
  const format = useDateFormat();
  const [status, setStatus] = useState<Status>("open");
  const query = usePartnerInvitations();
  const panel = usePartnersPanel();
  const selected =
    panel?.selection?.organizationId === activeOrganizationId
      ? panel.selection.invitationId
      : null;
  const invitations = query.data?.filter(
    (item) => invitationStatus(item) === status,
  );

  return (
    <section
      data-testid="partners-inbox"
      tabIndex={-1}
      className={partnersMainClass}
      aria-label={t("workspace.inbox")}
    >
      <header className="space-y-3">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          {t("workspace.inbox")}
        </h1>
        <div className="flex flex-wrap gap-1.5">
          {statuses.map((value) => (
            <ListButton
              key={value}
              data-testid={`invitation-filter-${value}`}
              aria-pressed={status === value}
              className="border-border"
              onClick={() => setStatus(value)}
            >
              {t(`setup.${value}`)}
            </ListButton>
          ))}
        </div>
      </header>
      {query.isError ? (
        <LoadError query={query} />
      ) : !invitations ? (
        <PartnersRowsSkeleton />
      ) : invitations.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t(
            query.data?.length
              ? "workspace.noInvitationsForStatus"
              : "workspace.noInvitations",
          )}
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {invitations.map((item) => (
            <li key={item.id} className="py-1">
              <ListButton
                data-testid={`invitation-row-${item.id}`}
                data-status={status}
                aria-pressed={selected === item.id}
                className="min-h-14 w-full flex-wrap justify-between gap-2 p-2 text-start"
                onClick={(event) =>
                  panel?.open(activeOrganizationId, item.id, event.currentTarget)
                }
              >
                <span className="grid min-w-0 flex-1 gap-1">
                  <span className="text-sm font-semibold wrap-anywhere">
                    {item.recipientEmail}
                  </span>
                  <span className="wrap-anywhere text-muted-foreground">
                    {item.projectName}
                  </span>
                </span>
                <span className="flex max-w-full flex-wrap items-center gap-2">
                  <StatusPill
                    tone={
                      status === "open"
                        ? "attention"
                        : status === "used"
                          ? "success"
                          : "muted"
                    }
                    compact
                  >
                    {t(`setup.${status}`)}
                  </StatusPill>
                  <span className="text-muted-foreground">
                    {t("setup.expires")}{" "}
                    <time dateTime={item.expiresAt.toISOString()}>
                      {format.format(item.expiresAt, "dateTime.medium")}
                    </time>
                  </span>
                </span>
              </ListButton>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
