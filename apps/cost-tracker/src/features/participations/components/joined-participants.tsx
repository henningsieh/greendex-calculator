"use client";

import { useTranslations } from "@greendex/i18n/client";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { participationPath } from "@/app/paths";
import { ButtonLink } from "@/components/button-link";
import { useConfirmDialog } from "@/components/confirm-dialog";
import { EntityIcon } from "@/components/entity-icon";
import { Button } from "@/components/ui/button";
import {
  hasJoinedParticipantFilters,
  JoinedParticipantFilters,
} from "@/features/participations/components/joined-participant-filters";
import {
  EmptyJoinedParticipants,
  JoinedParticipantCard,
  JoinedParticipantsSection,
} from "@/features/participations/components/joined-participants-presentation";
import { ParticipantGrid } from "@/features/participations/components/participant-card";
import { orpcQuery } from "@/lib/orpc/orpc";
import { isPresentationRefusal } from "@/lib/orpc/presentation-refusal";
import type { Outputs } from "@/lib/orpc/router";
import { viewTransitionType } from "@/lib/view-transitions";

export function JoinedParticipants({
  data,
  partnershipId,
  entryAccess,
  archived,
  removeParticipation,
  setFeedback,
}: {
  data: Pick<
    Outputs["participations"]["listPartnership"],
    "participations" | "projectName"
  >;
  partnershipId: string;
  entryAccess: { permitted: boolean };
  archived: boolean;
  removeParticipation: {
    isPending: boolean;
    variables: string | undefined;
    mutate: (id: string) => void;
  };
  setFeedback: (value: undefined) => void;
}) {
  const t = useTranslations("participations");
  const { confirm, dialog } = useConfirmDialog();
  const [search, setSearch] = useState("");
  const [agreement, setAgreement] = useState("all");
  const showFilters = hasJoinedParticipantFilters(data.participations.length);
  const progress = useQuery(
    orpcQuery.participations.listOnboardingProgress.queryOptions({
      input: { partnershipId },
      enabled: showFilters && entryAccess.permitted,
      retry: false,
      meta: { costTrackerORPC: true },
    }),
  );
  const agreementProgress =
    entryAccess.permitted && progress.isSuccess
      ? ({
          state: "available",
          byParticipation: new Map(
            progress.data.flatMap((row) =>
              row.participationId
                ? [[row.participationId, row.agreement] as const]
                : [],
            ),
          ),
        } as const)
      : entryAccess.permitted && progress.isPending
        ? ({ state: "loading" } as const)
        : ({
            state: "unavailable",
            canRetry:
              entryAccess.permitted &&
              progress.isError &&
              !isPresentationRefusal(progress.error),
          } as const);
  const effectiveAgreement =
    agreementProgress.state === "available" ? agreement : "all";
  const agreementByParticipation =
    agreementProgress.state === "available"
      ? agreementProgress.byParticipation
      : undefined;
  const term = search.trim().toLocaleLowerCase();
  const visible = data.participations.filter((participant) => {
    if (!showFilters) return true;
    const matchesSearch = [participant.displayName, participant.email].some(
      (value) => value?.toLocaleLowerCase().includes(term),
    );
    return (
      matchesSearch &&
      (effectiveAgreement === "all" ||
        effectiveAgreement ===
          (agreementByParticipation?.get(participant.id) ?? "unknown"))
    );
  });
  return (
    <JoinedParticipantsSection
      count={data.participations.length}
      projectName={data.projectName}
    >
      {dialog}
      {showFilters && (
        <JoinedParticipantFilters
          search={search}
          agreement={effectiveAgreement}
          onSearchChange={setSearch}
          onAgreementChange={
            agreementProgress.state === "available" ? setAgreement : undefined
          }
        >
          {agreementProgress.state === "loading" && (
            <output className="text-sm text-muted-foreground">
              {t("joined.agreementLoading")}
            </output>
          )}
          {agreementProgress.state === "unavailable" && (
            <div
              data-testid="agreement-progress-unavailable"
              className="flex items-center gap-2"
            >
              <output className="text-sm text-muted-foreground">
                {t("joined.agreementUnknown")}
              </output>
              {agreementProgress.canRetry && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={progress.isFetching}
                  onClick={() => void progress.refetch()}
                >
                  {t("loading.retry")}
                </Button>
              )}
            </div>
          )}
        </JoinedParticipantFilters>
      )}
      <ParticipantGrid label={t("joined.title")}>
        {data.participations.length === 0 ? (
          <EmptyJoinedParticipants />
        ) : visible.length === 0 ? (
          <EmptyJoinedParticipants filtered />
        ) : (
          visible.map((participant) => {
            const titleId = `participant-title-${participant.id}`;
            const details = (
              <ButtonLink
                key="details"
                describedBy={titleId}
                href={participationPath(partnershipId, participant.id)}
                icon={<EntityIcon entity="participant" />}
                testId={`participant-details-${participant.id}`}
                transitionTypes={[viewTransitionType.forward]}
              >
                <span className="min-w-0 wrap-anywhere">
                  {t("joined.detailsFor")}
                </span>
              </ButtonLink>
            );
            const remove = (
              <Button
                key="remove"
                type="button"
                variant="destructive"
                size="sm"
                disabled={archived || removeParticipation.isPending}
                aria-describedby={titleId}
                data-testid={`remove-participation-${participant.id}`}
                onClick={async () => {
                  if (
                    await confirm({
                      title: t("confirmations.removeParticipation.title"),
                      description: t(
                        "confirmations.removeParticipation.description",
                        { participant: participant.displayName },
                      ),
                      confirmText: t("confirmations.removeParticipation.execute"),
                      isDestructive: true,
                    })
                  ) {
                    setFeedback(undefined);
                    removeParticipation.mutate(participant.id);
                  }
                }}
              >
                <span className="min-w-0 text-center wrap-anywhere">
                  {removeParticipation.isPending &&
                  removeParticipation.variables === participant.id
                    ? t("confirmations.pending")
                    : t("surface.remove")}
                </span>
              </Button>
            );
            return (
              <li
                key={participant.id}
                data-testid={`joined-participant-${participant.id}`}
              >
                <JoinedParticipantCard
                  participant={participant}
                  titleId={titleId}
                  actions={entryAccess.permitted ? [details, remove] : [details]}
                />
              </li>
            );
          })
        )}
      </ParticipantGrid>
    </JoinedParticipantsSection>
  );
}
