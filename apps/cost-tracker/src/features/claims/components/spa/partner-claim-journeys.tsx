"use client";

import { useTranslations } from "@greendex/i18n/client";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@ui-sdk/react/button";
import { Input } from "@ui-sdk/react/input";
import { LoaderCircleIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";

import {
  ClaimErrorAlert,
  ClaimField,
  ClaimSelectField,
  claimInputClass,
  claimPrimaryActionClass,
  claimSecondaryActionClass,
  claimSectionClass,
} from "@/features/claims/components/spa/claim-form-controls";
import { ClaimJourneyFacts } from "@/features/claims/components/spa/claim-readonly";
import { journeyIssueField } from "@/features/claims/components/spa/partner-claim-state";
import type {
  ClaimJourney,
  ClaimJourneyValues,
  ClaimRelevantParticipation,
} from "@/features/claims/types";
import { JourneyInputSchema } from "@/features/participations/validation-schemas";
import { useNotifications } from "@/features/shell/components/notifications";
import { getORPCErrorPresentation } from "@/lib/orpc/error-message";
import { FieldErrorMessage } from "@/lib/orpc/error-presentation";
import { orpc } from "@/lib/orpc/orpc";

function JourneyEditorForm({
  partnershipId,
  participant,
  journey,
  writable,
  refresh,
  onComplete,
  onCancel,
}: {
  partnershipId: string;
  participant: ClaimRelevantParticipation;
  journey?: ClaimJourney;
  writable: boolean;
  refresh: () => Promise<void>;
  onComplete: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations("claims");
  const notifications = useNotifications();
  const [error, setError] = useState<{ error: unknown } | null>(null);
  const defaults: ClaimJourneyValues = {
    partnershipId,
    projectParticipantId: participant.id,
    origin: journey?.origin ?? "",
    destination: journey?.destination ?? "",
    tripType: journey?.tripType ?? "one-way",
    erasmusDistanceKm: journey?.erasmusDistanceKm ?? "",
  };
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm<ClaimJourneyValues>({
    resolver: zodResolver(JourneyInputSchema),
    defaultValues: defaults,
  });
  const id = `partner-journey-${participant.id}`;

  useEffect(() => {
    document.getElementById(`${id}-origin`)?.focus();
  }, [id]);

  const save = handleSubmit(async (values) => {
    if (!writable) return;
    setError(null);
    try {
      if (journey) await orpc.journeys.update(values);
      else await orpc.journeys.save(values);
      notifications.show(
        t(
          journey
            ? "workspace.toast.journeyCorrected"
            : "workspace.toast.journeySaved",
        ),
      );
      await refresh();
      onComplete();
    } catch (cause) {
      const presentation = getORPCErrorPresentation(cause);
      let mapped = false;
      for (const issue of presentation.issues ?? []) {
        const field = journeyIssueField(issue.path);
        if (field) {
          setFieldError(
            field,
            { type: "server", message: issue.id },
            { shouldFocus: !mapped },
          );
          mapped = true;
        }
      }
      if (!mapped) setError({ error: cause });
    }
  });

  return (
    <form
      className="grid gap-4 rounded-lg border border-border p-3"
      noValidate
      aria-busy={isSubmitting}
      onSubmit={save}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <ClaimField
          id={`${id}-origin`}
          label={t("workspace.journey.origin")}
          error={
            errors.origin && <FieldErrorMessage message={errors.origin.message} />
          }
        >
          {(props) => (
            <Input
              {...props}
              {...register("origin")}
              className={claimInputClass}
              disabled={isSubmitting || !writable}
              autoComplete="off"
            />
          )}
        </ClaimField>
        <ClaimField
          id={`${id}-destination`}
          label={t("workspace.journey.destination")}
          error={
            errors.destination && (
              <FieldErrorMessage message={errors.destination.message} />
            )
          }
        >
          {(props) => (
            <Input
              {...props}
              {...register("destination")}
              className={claimInputClass}
              disabled={isSubmitting || !writable}
              autoComplete="off"
            />
          )}
        </ClaimField>
        <Controller
          control={control}
          name="tripType"
          render={({ field }) => (
            <ClaimSelectField
              id={`${id}-trip-type`}
              label={t("workspace.journey.tripType")}
              value={field.value}
              inputRef={field.ref}
              onBlur={field.onBlur}
              onValueChange={field.onChange}
              disabled={isSubmitting || !writable}
              options={[
                {
                  value: "one-way",
                  label: t("workspace.journey.oneWay"),
                },
                {
                  value: "round-trip",
                  label: t("workspace.journey.roundTrip"),
                },
              ]}
              error={
                errors.tripType && (
                  <FieldErrorMessage message={errors.tripType.message} />
                )
              }
            />
          )}
        />
        <ClaimField
          id={`${id}-distance`}
          label={t("workspace.journey.distance")}
          hint={t("workspace.journey.distanceHelp")}
          error={
            errors.erasmusDistanceKm && (
              <FieldErrorMessage message={errors.erasmusDistanceKm.message} />
            )
          }
        >
          {(props) => (
            <Input
              {...props}
              {...register("erasmusDistanceKm")}
              className={`${claimInputClass} font-mono`}
              disabled={isSubmitting || !writable}
              inputMode="decimal"
              autoComplete="off"
            />
          )}
        </ClaimField>
      </div>
      <ClaimErrorAlert error={error} />
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          data-testid={`${id}-cancel`}
          disabled={isSubmitting}
          className={claimSecondaryActionClass}
          onClick={() => {
            reset(defaults);
            onCancel();
          }}
        >
          {t("workspace.common.cancel")}
        </Button>
        <Button
          type="submit"
          data-testid={`${id}-save`}
          disabled={isSubmitting || !writable}
          className={claimPrimaryActionClass}
        >
          {isSubmitting && (
            <LoaderCircleIcon
              aria-hidden
              className="size-4 motion-safe:animate-spin"
            />
          )}
          {t(
            journey
              ? "workspace.journey.saveCorrection"
              : "workspace.journey.save",
          )}
        </Button>
      </div>
    </form>
  );
}

function ParticipantJourneyRow({
  partnershipId,
  participant,
  journey,
  canAdd,
  canEdit,
  writesPaused,
  refresh,
}: {
  partnershipId: string;
  participant: ClaimRelevantParticipation;
  journey?: ClaimJourney;
  canAdd: boolean;
  canEdit: boolean;
  writesPaused: boolean;
  refresh: () => Promise<void>;
}) {
  const t = useTranslations("claims");
  const trigger = useRef<HTMLButtonElement>(null);
  const [editing, setEditing] = useState(false);
  const allowed = journey ? canEdit : canAdd;
  const writable = allowed && !writesPaused;

  function returnFocus() {
    setEditing(false);
    requestAnimationFrame(() => trigger.current?.focus());
  }

  return (
    <li
      id={journey ? `journey-${participant.id}` : `journey-gap-${participant.id}`}
      data-testid="partner-claim-journey"
      data-participant-id={participant.id}
      className="space-y-3 py-4 first:pt-0 last:pb-0"
    >
      <section aria-label={participant.displayName} className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold wrap-anywhere">
              {participant.displayName}
            </h3>
            {journey ? (
              <div className="mt-1 text-sm">
                <ClaimJourneyFacts
                  journey={{
                    origin: journey.origin,
                    destination: journey.destination,
                    tripType: journey.tripType,
                    erasmusDistanceKm: journey.erasmusDistanceKm,
                  }}
                  showParticipant={false}
                />
              </div>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">
                {t("workspace.journey.missing", {
                  name: participant.displayName,
                })}
              </p>
            )}
          </div>
          {writable && !editing && (
            <Button
              ref={trigger}
              type="button"
              data-testid={`partner-journey-edit-${participant.id}`}
              className={claimSecondaryActionClass}
              onClick={() => setEditing(true)}
            >
              {t(
                journey
                  ? "workspace.journey.correctFor"
                  : "workspace.journey.add",
              )}
            </Button>
          )}
        </div>
        {editing && allowed && (
          <JourneyEditorForm
            partnershipId={partnershipId}
            participant={participant}
            journey={journey}
            writable={writable}
            refresh={refresh}
            onComplete={returnFocus}
            onCancel={returnFocus}
          />
        )}
      </section>
    </li>
  );
}

export function PartnerClaimJourneys({
  partnershipId,
  participants,
  journeys,
  canAdd,
  canEdit,
  writesPaused,
  refresh,
}: {
  partnershipId: string;
  participants: readonly ClaimRelevantParticipation[];
  journeys: readonly ClaimJourney[];
  canAdd: boolean;
  canEdit: boolean;
  writesPaused: boolean;
  refresh: () => Promise<void>;
}) {
  const t = useTranslations("claims");
  return (
    <section
      id="claim-journeys"
      aria-labelledby="claim-journeys-title"
      className={claimSectionClass}
      data-testid="partner-claim-journeys"
    >
      <div className="space-y-1">
        <h2 id="claim-journeys-title" className="text-lg font-semibold">
          {t("workspace.journey.title")}
        </h2>
        {!participants.length && (
          <p className="text-sm text-muted-foreground">
            {t("workspace.participants.empty")}
          </p>
        )}
      </div>
      {participants.length > 0 && (
        <ul className="divide-y divide-border">
          {participants.map((participant) => (
            <ParticipantJourneyRow
              key={participant.id}
              partnershipId={partnershipId}
              participant={participant}
              journey={journeys.find(
                (item) => item.projectParticipantId === participant.id,
              )}
              canAdd={canAdd}
              canEdit={canEdit}
              writesPaused={writesPaused}
              refresh={refresh}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
