"use client";

import { useTranslations } from "@greendex/i18n/client";
import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircleIcon } from "lucide-react";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";

import { ErrorPresentation } from "@/components/error-presentation/error-presentation";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import type { UserSummary } from "@/features/authentication/types";
import type { EditNameValues } from "@/features/user-settings/types";
import { EditNameSchema } from "@/features/user-settings/validation-schemas";
import { useRouter } from "@/lib/i18n/routing";
import { orpc } from "@/lib/orpc/orpc";

type EditNameFormProps = UserSummary;

export function EditNameForm({ email, name }: EditNameFormProps) {
  const router = useRouter();
  const t = useTranslations("settings.name");
  const [error, setError] = useState<React.ReactNode>();
  const form = useForm<EditNameValues>({
    resolver: zodResolver(EditNameSchema),
    defaultValues: { name },
  });

  async function saveName(values: EditNameValues) {
    setError(undefined);

    try {
      await orpc.authentication.updateUser({ name: values.name });

      form.reset(values);
      toast.add({ title: t("success"), type: "success" });
      router.refresh();
    } catch (error) {
      setError(<ErrorPresentation error={error} />);
    }
  }

  return (
    <form onSubmit={form.handleSubmit(saveName)}>
      <FieldGroup className="max-w-lg gap-6">
        <Controller
          control={form.control}
          name="name"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={field.name}>{t("label")}</FieldLabel>
              <Input
                {...field}
                data-testid="account-name"
                aria-invalid={fieldState.invalid}
                autoComplete="name"
                disabled={form.formState.isSubmitting}
                id={field.name}
                onChange={(event) => {
                  setError(undefined);
                  field.onChange(event);
                }}
              />
              <FieldDescription>{t("description")}</FieldDescription>
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />

        <Field>
          <FieldLabel htmlFor="account-email">{t("emailLabel")}</FieldLabel>
          <Input
            disabled
            data-testid="account-email"
            id="account-email"
            type="email"
            value={email}
          />
          <FieldDescription>{t("emailDescription")}</FieldDescription>
        </Field>

        {error && <FieldError data-testid="name-form-error">{error}</FieldError>}

        <Button
          data-testid="save-account-name"
          className="w-fit"
          disabled={form.formState.isSubmitting || !form.formState.isDirty}
          type="submit"
        >
          {form.formState.isSubmitting && (
            <LoaderCircleIcon
              className="motion-safe:animate-spin"
              data-icon="inline-start"
            />
          )}
          {form.formState.isSubmitting ? t("saving") : t("save")}
        </Button>
      </FieldGroup>
    </form>
  );
}
