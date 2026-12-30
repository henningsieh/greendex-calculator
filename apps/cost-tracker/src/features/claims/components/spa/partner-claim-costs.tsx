"use client";

import { PARTICIPANT_TRANSPORT_EMISSION_PROFILES } from "@greendex/config/transport-emission-profiles";
import { useTranslations } from "@greendex/i18n/client";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@ui-sdk/react/button";
import { Checkbox, CheckboxIndicator } from "@ui-sdk/react/checkbox";
import { Field, FieldLabel, FieldLegend, FieldSet } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { CheckIcon, LoaderCircleIcon } from "lucide-react";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";

import { claimTransportLabelKey } from "@/features/claims/claim-presentation";
import {
  ClaimErrorAlert,
  ClaimField,
  ClaimSelectField,
  claimInputClass,
  claimPrimaryActionClass,
  claimSecondaryActionClass,
  claimSectionClass,
} from "@/features/claims/components/spa/claim-form-controls";
import {
  ClaimCostList,
  type ClaimCostEntryFact,
} from "@/features/claims/components/spa/claim-readonly";
import {
  costIssueField,
  enteredShareTotal,
} from "@/features/claims/components/spa/partner-claim-state";
import type {
  ClaimCost,
  ClaimCostSaveValues,
  ClaimRelevantParticipation,
  ClaimProofDocument,
} from "@/features/claims/types";
import { CostSaveInputSchema } from "@/features/claims/validation-schemas";
import { useNotifications } from "@/features/shell/components/notifications";
import { getORPCErrorPresentation } from "@/lib/orpc/error-message";
import { FieldErrorMessage } from "@/lib/orpc/error-presentation";
import { orpc } from "@/lib/orpc/orpc";

export function PartnerClaimCosts({
  partnershipId,
  participants,
  entries,
  documents,
  editable,
  refresh,
}: {
  partnershipId: string;
  participants: readonly ClaimRelevantParticipation[];
  entries: readonly ClaimCost[];
  documents: readonly ClaimProofDocument[];
  editable: boolean;
  refresh: () => Promise<void>;
}) {
  const t = useTranslations("claims");
  const notifications = useNotifications();
  const [error, setError] = useState<{ error: unknown } | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    getValues,
    setValue,
    setError: setFieldError,
    clearErrors,
    control,
    formState: { errors, isSubmitting },
  } = useForm<ClaimCostSaveValues>({
    resolver: zodResolver(CostSaveInputSchema),
    defaultValues: {
      partnershipId,
      entryId: undefined,
      transportProfile: PARTICIPANT_TRANSPORT_EMISSION_PROFILES[0],
      amountEur: "",
      allocationMethod: "equal",
      allocations: [],
    },
  });
  const entryId = useWatch({ control, name: "entryId" });
  const amount = useWatch({ control, name: "amountEur" }) ?? "";
  const method = useWatch({ control, name: "allocationMethod" }) ?? "equal";
  const allocations = useWatch({ control, name: "allocations" }) ?? [];

  function edit(entry: ClaimCost) {
    if (isSubmitting) return;
    setError(null);
    reset({
      partnershipId,
      entryId: entry.id,
      transportProfile: entry.transportProfile,
      amountEur: entry.amountEur,
      allocationMethod: entry.allocationMethod,
      allocations: entry.allocations.map((item) => ({
        projectParticipantId: item.projectParticipantId,
        ...(entry.allocationMethod === "percentage"
          ? { percentage: item.percentage ?? "" }
          : entry.allocationMethod === "amount"
            ? { amountEur: item.amountEur ?? "" }
            : {}),
      })),
    });
    requestAnimationFrame(() =>
      document.getElementById("partner-cost-transport")?.focus(),
    );
  }

  function addNew(values?: ClaimCostSaveValues) {
    reset({
      partnershipId,
      entryId: undefined,
      transportProfile:
        values?.transportProfile ?? PARTICIPANT_TRANSPORT_EMISSION_PROFILES[0],
      amountEur: "",
      allocationMethod: values?.allocationMethod ?? "equal",
      allocations: [],
    });
    setError(null);
  }

  const save = handleSubmit(async (values) => {
    if (!editable) return;
    setError(null);
    try {
      await orpc.costs.save(values);
      if (getValues("entryId") === values.entryId) addNew(values);
      notifications.show(t("workspace.toast.costSaved"));
      await refresh();
    } catch (cause) {
      const issues = getORPCErrorPresentation(cause).issues ?? [];
      let mapped = false;
      for (const issue of issues) {
        const field = costIssueField(issue.path, values.allocations.length);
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

  const shareTotal =
    method === "equal"
      ? undefined
      : enteredShareTotal(
          allocations.map(
            (item) =>
              (method === "percentage" ? item.percentage : item.amountEur) || "0",
          ),
          method,
        );
  const participantNames = new Map(
    participants.map((participant) => [participant.id, participant.displayName]),
  );
  const costEntries: ClaimCostEntryFact[] = entries.map((entry) => ({
    id: entry.id,
    transportProfile: entry.transportProfile,
    amountEur: entry.amountEur,
    allocationMethod: entry.allocationMethod,
    allocations: entry.allocations.map((share) => ({
      participantId: share.projectParticipantId,
      participantName:
        participantNames.get(share.projectParticipantId) ??
        t("workspace.copy.participant"),
      percentage: share.percentage,
      amountEur: share.amountEur,
    })),
    documents: entry.proofDocumentIds.flatMap((id) => {
      const document = documents.find((item) => item.id === id);
      return [
        document
          ? {
              id: document.id,
              originalFileName: document.originalFileName,
              mediaType: document.mediaType,
              byteSize: document.byteSize,
            }
          : {
              id,
              originalFileName: t("workspace.proof.documentFallback"),
              mediaType: "",
              byteSize: 0,
            },
      ];
    }),
  }));

  return (
    <section
      id="claim-costs"
      aria-labelledby="claim-costs-title"
      className={claimSectionClass}
      data-testid="partner-claim-costs"
    >
      <div className="space-y-1">
        <h2 id="claim-costs-title" className="text-lg font-semibold">
          {t("workspace.cost.title")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("document.caption")}</p>
      </div>
      {entries.length === 0 ? (
        <p className="text-sm text-muted-foreground" data-testid="costs-empty">
          {t("workspace.cost.empty")}
        </p>
      ) : (
        <ClaimCostList
          emptyDocumentLabel={t("workspace.proof.none")}
          entries={costEntries}
          entryTestId="partner-claim-cost-entry"
          partnershipId={partnershipId}
          renderEntryAction={
            editable
              ? (entry) => {
                  const source = entries.find((item) => item.id === entry.id);
                  return source ? (
                    <Button
                      type="button"
                      data-testid={`partner-cost-edit-${entry.id}`}
                      disabled={isSubmitting}
                      className={claimSecondaryActionClass}
                      onClick={() => edit(source)}
                    >
                      {t("workspace.cost.edit")}
                    </Button>
                  ) : null;
                }
              : undefined
          }
        />
      )}
      {editable && (
        <form
          className="grid gap-4 rounded-lg border border-border p-3"
          noValidate
          aria-busy={isSubmitting}
          onSubmit={save}
        >
          <h3 className="text-sm font-semibold">
            {t(entryId ? "workspace.copy.editCost" : "workspace.copy.addCost")}
          </h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Controller
              control={control}
              name="transportProfile"
              render={({ field }) => (
                <ClaimSelectField
                  id="partner-cost-transport"
                  label={t("workspace.cost.transport")}
                  value={field.value}
                  inputRef={field.ref}
                  onBlur={field.onBlur}
                  onValueChange={field.onChange}
                  disabled={isSubmitting}
                  options={PARTICIPANT_TRANSPORT_EMISSION_PROFILES.map(
                    (profile) => ({
                      value: profile,
                      label: t(claimTransportLabelKey(profile)),
                    }),
                  )}
                  error={
                    errors.transportProfile && (
                      <FieldErrorMessage
                        message={errors.transportProfile.message}
                      />
                    )
                  }
                />
              )}
            />
            <ClaimField
              id="partner-cost-amount"
              label={t("workspace.cost.exactTotal")}
              error={
                errors.amountEur && (
                  <FieldErrorMessage message={errors.amountEur.message} />
                )
              }
            >
              {(props) => (
                <Input
                  {...props}
                  {...register("amountEur")}
                  className={`${claimInputClass} font-mono`}
                  disabled={isSubmitting}
                  inputMode="decimal"
                  autoComplete="off"
                />
              )}
            </ClaimField>
            <Controller
              control={control}
              name="allocationMethod"
              render={({ field }) => (
                <ClaimSelectField
                  id="partner-cost-method"
                  label={t("workspace.cost.allocationMethod")}
                  value={field.value}
                  inputRef={field.ref}
                  onBlur={field.onBlur}
                  disabled={isSubmitting}
                  onValueChange={(next) => {
                    field.onChange(next);
                    clearErrors("allocations");
                    setValue(
                      "allocations",
                      allocations.map((item) => ({
                        projectParticipantId: item.projectParticipantId,
                        ...(next === "percentage"
                          ? {
                              percentage: item.percentage ?? item.amountEur ?? "",
                            }
                          : next === "amount"
                            ? {
                                amountEur:
                                  item.amountEur ?? item.percentage ?? "",
                              }
                            : {}),
                      })),
                      { shouldDirty: true, shouldValidate: true },
                    );
                  }}
                  options={[
                    { value: "equal", label: t("workspace.cost.equal") },
                    {
                      value: "percentage",
                      label: t("workspace.cost.percentage"),
                    },
                    { value: "amount", label: t("workspace.cost.amount") },
                  ]}
                  error={
                    errors.allocationMethod && (
                      <FieldErrorMessage
                        message={errors.allocationMethod.message}
                      />
                    )
                  }
                />
              )}
            />
          </div>
          <FieldSet
            data-testid="partner-cost-participations"
            disabled={isSubmitting}
            className="grid gap-2"
          >
            <FieldLegend className="text-sm font-medium">
              {t("workspace.cost.coveredParticipations")}
            </FieldLegend>
            {participants.map((item) => {
              const index = allocations.findIndex(
                (allocation) => allocation.projectParticipantId === item.id,
              );
              const rowError =
                index >= 0 ? errors.allocations?.[index] : undefined;
              const shareError =
                rowError?.percentage || rowError?.amountEur || rowError?.message;
              const shareMessage = [
                rowError?.percentage?.message,
                rowError?.amountEur?.message,
                rowError?.message,
              ].find((message) => message != null);
              return (
                <div
                  key={item.id}
                  className="grid gap-2 rounded-md p-2 hover:bg-muted/40"
                >
                  <Field className="flex min-h-9 items-center gap-2 text-sm">
                    <Checkbox
                      data-testid={`partner-cost-participation-${item.id}`}
                      checked={index !== -1}
                      disabled={isSubmitting}
                      onCheckedChange={(checked) => {
                        clearErrors("allocations");
                        setValue(
                          "allocations",
                          checked === true
                            ? [
                                ...allocations,
                                {
                                  projectParticipantId: item.id,
                                  ...(method === "percentage"
                                    ? { percentage: "" }
                                    : method === "amount"
                                      ? { amountEur: "" }
                                      : {}),
                                },
                              ]
                            : allocations.filter(
                                (allocation) =>
                                  allocation.projectParticipantId !== item.id,
                              ),
                          { shouldDirty: true, shouldValidate: true },
                        );
                      }}
                      className="grid size-5 shrink-0 place-items-center rounded-sm border border-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60 data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground"
                    >
                      <CheckboxIndicator>
                        <CheckIcon aria-hidden className="size-3.5" />
                      </CheckboxIndicator>
                    </Checkbox>
                    <FieldLabel className="wrap-anywhere">
                      {item.displayName}
                    </FieldLabel>
                  </Field>
                  {rowError?.projectParticipantId && (
                    <p role="alert" className="text-xs text-destructive">
                      <FieldErrorMessage
                        message={rowError.projectParticipantId.message}
                      />
                    </p>
                  )}
                  {method === "equal" && rowError?.message && (
                    <p role="alert" className="text-xs text-destructive">
                      <FieldErrorMessage message={rowError.message} />
                    </p>
                  )}
                  {index !== -1 && method !== "equal" && (
                    <ClaimField
                      id={`partner-cost-share-${item.id}`}
                      label={`${item.displayName} · ${t(
                        method === "percentage"
                          ? "workspace.copy.percentage"
                          : "workspace.copy.eurShare",
                      )}`}
                      error={
                        shareError && <FieldErrorMessage message={shareMessage} />
                      }
                    >
                      {(props) => (
                        <Input
                          {...props}
                          {...register(
                            `allocations.${index}.${method === "percentage" ? "percentage" : "amountEur"}`,
                          )}
                          className={`${claimInputClass} font-mono`}
                          disabled={isSubmitting}
                          inputMode="decimal"
                          autoComplete="off"
                        />
                      )}
                    </ClaimField>
                  )}
                </div>
              );
            })}
            {(errors.allocations?.message ||
              errors.allocations?.root?.message) && (
              <p role="alert" className="text-xs text-destructive">
                <FieldErrorMessage
                  message={
                    errors.allocations.message ?? errors.allocations.root?.message
                  }
                />
              </p>
            )}
          </FieldSet>
          <p
            aria-live="polite"
            data-testid="partner-cost-share-total"
            data-share-total={shareTotal}
            className="text-xs text-muted-foreground"
          >
            {method === "equal"
              ? t("workspace.copy.equalSplit", { count: allocations.length })
              : method === "percentage"
                ? t("workspace.copy.percentageTotal", {
                    total: String(shareTotal),
                  })
                : t("workspace.copy.amountTotal", {
                    total: String(shareTotal),
                    amount: amount || "0",
                  })}
          </p>
          <ClaimErrorAlert error={error} />
          <div className="flex flex-wrap justify-end gap-2">
            {entryId && (
              <Button
                type="button"
                data-testid="partner-cost-cancel-edit"
                disabled={isSubmitting}
                className={claimSecondaryActionClass}
                onClick={() => addNew()}
              >
                {t("workspace.common.cancel")}
              </Button>
            )}
            <Button
              type="submit"
              data-testid="partner-cost-save"
              disabled={isSubmitting}
              className={claimPrimaryActionClass}
            >
              {isSubmitting && (
                <LoaderCircleIcon
                  aria-hidden
                  className="size-4 motion-safe:animate-spin"
                />
              )}
              {t("workspace.cost.save")}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
