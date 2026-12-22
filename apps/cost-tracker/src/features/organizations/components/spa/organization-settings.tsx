"use client";

import type { EUCountryCode } from "@greendex/config/eu-countries";
import { useLocale, useTranslations } from "@greendex/i18n/client";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  useIsMutating,
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldError, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { ChevronDownIcon, LoaderCircleIcon } from "lucide-react";
import { useMemo } from "react";
import { Controller, useForm } from "react-hook-form";

import { useOrganizationWriteFeedback } from "@/features/organizations/components/spa/use-organization-write-feedback";
import {
  isOrganizationSwitchBlocked,
  useOrganizationSwitchBlocked,
  waitForOrganizationSwitch,
} from "@/features/organizations/organization-switch";
import type { OrganizationSettingsValues } from "@/features/organizations/types";
import {
  ORGANIZATION_NAME_MAX_LENGTH,
  ORGANIZATION_NAME_MIN_LENGTH,
  OrganizationSettingsInputSchema,
} from "@/features/organizations/validation-schemas";
import { useNotifications } from "@/features/shell/components/notifications";
import { useRouter } from "@/lib/i18n/routing";
import { orpcQuery } from "@/lib/orpc/orpc";
import type { Outputs } from "@/lib/orpc/router";
import { useApiReasonText } from "@/lib/orpc/use-api-error-text";
import { CountryFlag } from "@/ui-sdk/country-flag";
import { getEUCountryOptions } from "@/ui-sdk/eu-country-names";

import motion from "@/ui-sdk/motion.module.css";

const inputClass =
  "min-h-10 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none aria-invalid:border-destructive disabled:cursor-not-allowed disabled:opacity-60";
const buttonClass =
  "inline-flex min-h-10 w-fit items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground enabled:hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50";
const selectItemClass =
  "rounded-md px-2.5 py-2 text-sm text-popover-foreground select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground data-selected:font-semibold";

export function OrganizationSettings({
  activeOrganizationId,
  isCurrent,
}: {
  activeOrganizationId: string;
  isCurrent: () => boolean;
}) {
  const { data } = useSuspenseQuery(
    orpcQuery.organizations.getSettings.queryOptions({
      input: { organizationId: activeOrganizationId },
      meta: { costTrackerORPC: true },
    }),
  );
  const reasonText = useApiReasonText();
  if (data.id !== activeOrganizationId) {
    return (
      <p
        role="alert"
        data-testid="spa-organization-settings-mismatch"
        className="text-sm text-destructive"
      >
        {reasonText("ORGANIZATION_CHANGED")}
      </p>
    );
  }
  return (
    <SettingsForm
      key={data.id}
      activeOrganizationId={activeOrganizationId}
      organization={data}
      isCurrent={isCurrent}
    />
  );
}

function SettingsForm({
  activeOrganizationId,
  organization,
  isCurrent,
}: {
  activeOrganizationId: string;
  organization: Outputs["organizations"]["getSettings"];
  isCurrent: () => boolean;
}) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const t = useTranslations("organizations");
  const locale = useLocale();
  const notifications = useNotifications();
  const feedback = useOrganizationWriteFeedback(isCurrent);
  const reasonText = useApiReasonText();
  const switchBlocked = useOrganizationSwitchBlocked();
  const countryOptions = getEUCountryOptions(locale).flatMap(({ code, label }) =>
    code ? [{ value: code, label }] : [],
  );
  const selectedCountry = (code: EUCountryCode | "") =>
    countryOptions.find((option) => option.value === code);
  const formValues = useMemo(
    () => ({ name: organization.name, country: organization.country }),
    [organization.name, organization.country],
  );
  const form = useForm<OrganizationSettingsValues>({
    resolver: zodResolver(OrganizationSettingsInputSchema),
    defaultValues: formValues,
    values: formValues,
    resetOptions: { keepDirtyValues: true },
  });
  const mutation = orpcQuery.organizations.updateSettings.mutationOptions({
    onSuccess: async (result, { name, country }) => {
      if (!(await waitForOrganizationSwitch(queryClient))) return;
      if (result.organizationId === undefined) {
        feedback.recoverUnverifiedResult();
        return;
      }
      if (result.organizationId !== activeOrganizationId) {
        await feedback.showError(reasonText("ORGANIZATION_CHANGED"));
        return;
      }
      if (feedback.canPresentResult()) {
        form.reset({ name, country }, { keepDirtyValues: false });
        notifications.show(t("settings.saved"));
      }
      router.refresh();
      await queryClient.invalidateQueries();
    },
    onError: feedback.onError,
  });
  const update = useMutation(mutation);
  const saving =
    useIsMutating({ mutationKey: mutation.mutationKey, exact: true }) > 0;
  const { defaultValues, errors, isDirty } = form.formState;
  const { name: nameError, country: countryError } = errors;
  const pending = update.isPending || feedback.recovering;
  const busy = pending || saving;

  return (
    <form
      className="grid w-full gap-5 rounded-xl border border-border bg-card p-4 @sm/work:p-6"
      data-testid="spa-organization-settings"
      onSubmit={form.handleSubmit((values) => {
        if (
          !feedback.recovering &&
          !isOrganizationSwitchBlocked(queryClient) &&
          (values.name !== defaultValues?.name ||
            values.country !== defaultValues?.country) &&
          !queryClient.isMutating({ mutationKey: mutation.mutationKey })
        ) {
          update.mutate({ organizationId: activeOrganizationId, ...values });
        }
      })}
    >
      <Controller
        control={form.control}
        name="name"
        render={({ field }) => (
          <Field name={field.name} invalid={!!nameError} className="grid gap-1.5">
            <FieldLabel className="text-sm font-medium">
              {t("settings.name")}
            </FieldLabel>
            <Input
              ref={field.ref}
              autoComplete="organization"
              className={inputClass}
              data-testid="spa-organization-name"
              aria-required="true"
              disabled={pending}
              value={field.value}
              onValueChange={field.onChange}
              onBlur={field.onBlur}
            />
            {nameError && (
              <FieldError
                match
                role="alert"
                className="text-sm text-destructive"
                data-testid="spa-organization-name-error"
              >
                {t("settings.nameLength", {
                  min: ORGANIZATION_NAME_MIN_LENGTH,
                  max: ORGANIZATION_NAME_MAX_LENGTH,
                })}
              </FieldError>
            )}
          </Field>
        )}
      />

      <Controller
        control={form.control}
        name="country"
        render={({ field }) => {
          const selected = selectedCountry(field.value);
          return (
            <Field
              name={field.name}
              invalid={!!countryError}
              className="grid max-w-xs gap-1.5"
            >
              <FieldLabel className="text-sm font-medium">
                {t("settings.country")}
              </FieldLabel>
              <Select<EUCountryCode>
                items={countryOptions}
                value={field.value}
                disabled={pending}
                onValueChange={(value) => {
                  if (value) field.onChange(value);
                }}
              >
                <SelectTrigger
                  ref={field.ref}
                  aria-required="true"
                  data-testid="spa-organization-country"
                  className={`${inputClass} flex items-center justify-between gap-2 text-start`}
                  onBlur={field.onBlur}
                >
                  <SelectValue className="inline-flex min-w-0 items-center gap-2">
                    {selected ? (
                      <span
                        data-country={selected.value}
                        className="inline-flex min-w-0 items-center gap-2"
                      >
                        <CountryFlag code={selected.value} />
                        <span className="truncate">{selected.label}</span>
                      </span>
                    ) : null}
                  </SelectValue>
                  <ChevronDownIcon
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground"
                  />
                </SelectTrigger>
                <SelectContent
                  className={`${motion.popup} z-50 max-h-(--available-height) min-w-(--anchor-width) overflow-y-auto rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg`}
                >
                  {countryOptions.map((option) => (
                    <SelectItem
                      key={option.value}
                      value={option.value}
                      label={option.label}
                      data-testid={`spa-country-option-${option.value}`}
                      className={selectItemClass}
                    >
                      <span
                        data-country={option.value}
                        className="inline-flex min-w-0 items-center gap-2"
                      >
                        <CountryFlag code={option.value} />
                        <span className="truncate">{option.label}</span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {countryError && (
                <FieldError
                  match
                  role="alert"
                  className="text-sm text-destructive"
                >
                  {t("settings.countryInvalid")}
                </FieldError>
              )}
            </Field>
          );
        }}
      />

      <Button
        type="submit"
        data-testid="spa-save-organization-settings"
        disabled={busy || !isDirty || switchBlocked}
        className={buttonClass}
      >
        {busy && (
          <LoaderCircleIcon
            aria-hidden
            className="size-4 shrink-0 motion-safe:animate-spin"
          />
        )}
        {t(busy ? "settings.saving" : "settings.save")}
      </Button>
      <span className="sr-only" aria-live="polite">
        {busy ? t("settings.saving") : ""}
      </span>
    </form>
  );
}
