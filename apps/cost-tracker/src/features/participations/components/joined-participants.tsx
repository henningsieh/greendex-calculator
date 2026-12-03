"use client";

import { useTranslations } from "@greendex/i18n/client";
import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";

import { participationPath } from "@/app/paths";
import { ButtonLink } from "@/components/button-link";
import { useConfirmDialog } from "@/components/confirm-dialog";
import { CountryValue } from "@/components/country-value";
import { EntityIcon } from "@/components/entity-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Field,
  FieldContent,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  ParticipantCard,
  ParticipantGrid,
} from "@/features/participations/components/participant-card";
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
  const searchId = useId();
  const agreementId = useId();
  const [search, setSearch] = useState("");
  const [agreement, setAgreement] = useState("all");
  const showFilters = data.participations.length > 6;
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
    <section data-testid="joined-participants" className="space-y-4">
      {dialog}
      <h2 className="text-lg font-semibold">{t("joined.title")}</h2>
      {data.participations.length > 0 && (
        <p className="text-sm text-muted-foreground">
          {t("joined.count", {
            count: data.participations.length,
            project: data.projectName,
          })}
        </p>
      )}
      {showFilters && (
        <FieldGroup className="flex-row flex-wrap gap-3">
          <Field className="w-auto max-w-full">
            <FieldContent>
              <FieldLabel htmlFor={searchId}>{t("joined.search")}</FieldLabel>
              <Input
                id={searchId}
                data-testid="joined-participant-search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </FieldContent>
          </Field>
          <Field
            className="w-auto max-w-full"
            data-disabled={agreementProgress.state !== "available"}
          >
            <FieldContent>
              <FieldLabel htmlFor={agreementId}>
                {t("joined.agreement")}
              </FieldLabel>
              <select
                id={agreementId}
                data-testid="joined-participant-agreement"
                className="h-10 rounded-md border bg-background px-3"
                value={effectiveAgreement}
                disabled={agreementProgress.state !== "available"}
                onChange={(event) => setAgreement(event.target.value)}
              >
                {(
                  [
                    "all",
                    "current",
                    "outdated",
                    "missing",
                    "unavailable",
                    "unknown",
                  ] as const
                ).map((status) => (
                  <option key={status} value={status}>
                    {t(`joined.agreementStatus.${status}`)}
                  </option>
                ))}
              </select>
            </FieldContent>
          </Field>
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
        </FieldGroup>
      )}
      <ParticipantGrid label={t("joined.title")}>
        {data.participations.length === 0 ? (
          <li data-testid="joined-participants-empty">
            <Card size="sm">
              <CardContent>{t("joined.empty")}</CardContent>
            </Card>
          </li>
        ) : visible.length === 0 ? (
          <li>
            <Card size="sm">
              <CardContent>{t("joined.noMatches")}</CardContent>
            </Card>
          </li>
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
                {t("joined.detailsFor")}
              </ButtonLink>
            );
            const remove = (
              <Button
                key="remove"
                type="button"
                variant="destructive"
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
                {removeParticipation.isPending &&
                removeParticipation.variables === participant.id
                  ? t("confirmations.pending")
                  : t("surface.remove")}
              </Button>
            );
            return (
              <li
                key={participant.id}
                data-testid={`joined-participant-${participant.id}`}
              >
                <ParticipantCard
                  name={participant.displayName}
                  titleId={titleId}
                  status={
                    <Badge variant="secondary" data-participation-state="joined">
                      {t("joined.joined")}
                    </Badge>
                  }
                  fields={[
                    {
                      label: t("report.email"),
                      value: participant.email ?? t("report.noEmail"),
                    },
                    {
                      label: t("joined.country"),
                      value: (
                        <CountryValue
                          code={participant.country}
                          fallback={t("details.notSet")}
                        />
                      ),
                    },
                  ]}
                  actions={entryAccess.permitted ? [details, remove] : [details]}
                />
              </li>
            );
          })
        )}
      </ParticipantGrid>
    </section>
  );
}
