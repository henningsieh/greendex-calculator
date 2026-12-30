"use client";

import { useTranslations } from "@greendex/i18n/client";

import { claimSectionClass } from "@/features/claims/components/spa/claim-form-controls";
import type { ClaimRelevantParticipation } from "@/features/claims/types";
import { Count } from "@/ui-sdk/data-value";

export function PartnerClaimParticipants({
  participants,
}: {
  participants: readonly ClaimRelevantParticipation[];
}) {
  const t = useTranslations("claims");
  return (
    <section
      id="claim-participants"
      aria-labelledby="claim-participants-title"
      className={claimSectionClass}
      data-testid="partner-claim-participants"
    >
      <div className="space-y-1">
        <h2 id="claim-participants-title" className="text-lg font-semibold">
          {t("workspace.participants.title")}{" "}
          <Count value={participants.length} />
        </h2>
        <p className="text-sm text-muted-foreground">
          {t("workspace.participants.description")}
        </p>
      </div>
      {participants.length === 0 ? (
        <p
          className="text-sm text-muted-foreground"
          data-testid="participants-empty"
        >
          {t("workspace.participants.empty")}
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border px-3">
          {participants.map((participant) => (
            <li
              key={participant.id}
              data-testid="claim-participant"
              data-participant-id={participant.id}
              className="py-3 text-sm font-medium wrap-anywhere"
            >
              {participant.displayName}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
