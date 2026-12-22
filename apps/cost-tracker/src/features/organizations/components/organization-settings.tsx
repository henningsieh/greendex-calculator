"use client";

import { useTranslations } from "@greendex/i18n/client";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  useIsMutating,
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";

import {
  ErrorPresentation,
  ErrorReason,
} from "@/components/error-presentation/error-presentation";
import { EUCountrySelector } from "@/components/eu-country-selector";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { useOrganizationSwitchBlocked } from "@/features/organizations/organization-switch";
import type { OrganizationSettingsValues } from "@/features/organizations/types";
import {
  ORGANIZATION_NAME_MAX_LENGTH,
  ORGANIZATION_NAME_MIN_LENGTH,
  OrganizationSettingsInputSchema,
} from "@/features/organizations/validation-schemas";
import { orpcQuery } from "@/lib/orpc/orpc";
import type { Outputs } from "@/lib/orpc/router";

export function OrganizationSettings({
  activeOrganizationId,
}: {
  activeOrganizationId: string;
}) {
  const { data } = useSuspenseQuery(
    orpcQuery.organizations.getSettings.queryOptions({
      input: { organizationId: activeOrganizationId },
      meta: { costTrackerORPC: true },
    }),
  );
  return (
    <SettingsForm
      key={data.id}
      activeOrganizationId={activeOrganizationId}
      organization={data}
    />
  );
}

function SettingsForm({
  activeOrganizationId,
  organization,
}: {
  activeOrganizationId: string;
  organization: Outputs["organizations"]["getSettings"];
}) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const t = useTranslations("organizations.settings");
  const switchBlocked = useOrganizationSwitchBlocked();
  const form = useForm<OrganizationSettingsValues>({
    resolver: zodResolver(OrganizationSettingsInputSchema),
    defaultValues: { name: organization.name, country: organization.country },
  });
  const mutation = orpcQuery.organizations.updateSettings.mutationOptions({
    onSuccess: async (result, { name, country }) => {
      if (result.organizationId !== activeOrganizationId) {
        toast.add({
          description: <ErrorReason reason="ORGANIZATION_CHANGED" />,
          title: t("saveError"),
          type: "error",
        });
        return;
      }
      form.reset({ name, country });
      toast.add({ title: t("saved"), type: "success" });
      router.refresh();
      await queryClient.invalidateQueries();
    },
    onError: (error) =>
      toast.add({
        description: <ErrorPresentation error={error} />,
        title: t("saveError"),
        type: "error",
      }),
  });
  const update = useMutation(mutation);
  const saving =
    useIsMutating({ mutationKey: mutation.mutationKey, exact: true }) > 0;
  const busy = update.isPending || saving;

  const { defaultValues, errors, isDirty } = form.formState;
  const { name: nameError, country: countryError } = errors;
  const mismatched = organization.id !== activeOrganizationId;

  return (
    <Card className="w-full max-w-2xl">
      <CardContent>
        <form
          onSubmit={form.handleSubmit((values) => {
            if (
              !mismatched &&
              !switchBlocked &&
              (values.name !== defaultValues?.name ||
                values.country !== defaultValues?.country) &&
              !queryClient.isMutating({ mutationKey: mutation.mutationKey })
            )
              update.mutate({ organizationId: activeOrganizationId, ...values });
          })}
        >
          <FieldGroup className="gap-4">
            {mismatched && (
              <p
                role="alert"
                data-testid="organization-settings-mismatch"
                className="text-sm text-destructive"
              >
                <ErrorReason reason="ORGANIZATION_CHANGED" />
              </p>
            )}
            <Field data-invalid={!!nameError}>
              <FieldLabel htmlFor="organization-name">{t("name")}</FieldLabel>
              <Input
                id="organization-name"
                data-testid="organization-name"
                autoComplete="organization"
                aria-required="true"
                aria-invalid={!!nameError}
                aria-describedby={
                  nameError ? "organization-name-error" : undefined
                }
                disabled={update.isPending || mismatched}
                {...form.register("name")}
              />
              {nameError && (
                <FieldError id="organization-name-error">
                  {t("nameLength", {
                    min: ORGANIZATION_NAME_MIN_LENGTH,
                    max: ORGANIZATION_NAME_MAX_LENGTH,
                  })}
                </FieldError>
              )}
            </Field>
            <Field className="max-w-xs" data-invalid={!!countryError}>
              <FieldLabel htmlFor="organization-country">
                {t("country")}
              </FieldLabel>
              <Controller
                control={form.control}
                name="country"
                render={({ field }) => (
                  <EUCountrySelector
                    id="organization-country"
                    data-testid="organization-country"
                    className="w-full"
                    aria-required="true"
                    aria-invalid={!!countryError}
                    aria-describedby={
                      countryError ? "organization-country-error" : undefined
                    }
                    disabled={update.isPending || mismatched}
                    value={field.value}
                    ref={field.ref}
                    onBlur={field.onBlur}
                    onValueChange={(value) => {
                      if (value) field.onChange(value);
                    }}
                  />
                )}
              />
              {countryError && (
                <FieldError id="organization-country-error">
                  {t("countryInvalid")}
                </FieldError>
              )}
            </Field>
            <Button
              data-testid="save-organization-settings"
              className="w-fit"
              disabled={busy || !isDirty || switchBlocked || mismatched}
              type="submit"
            >
              {busy ? t("saving") : t("save")}
            </Button>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}
