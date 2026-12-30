"use client";

import type { EUCountryCode } from "@greendex/config/eu-countries";
import { useLocale, useTranslations } from "@greendex/i18n/client";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  useIsMutating,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { Button } from "@ui-sdk/react/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { Textarea } from "@ui-sdk/react/textarea";
import { ChevronDownIcon, LoaderCircleIcon } from "lucide-react";
import {
  use,
  useLayoutEffect,
  useRef,
  useState,
  type ContextType,
  type ReactNode,
  type SubmitEvent,
} from "react";
import { Controller, useForm, useWatch } from "react-hook-form";

import { spaProjectPath } from "@/app/paths";
import {
  isOrganizationSwitchBlocked,
  useOrganizationSwitchBlocked,
  waitForOrganizationSwitch,
} from "@/features/organizations/organization-switch";
import {
  ProjectCreation,
  createProjectActionClass,
  createProjectPrimaryClass,
} from "@/features/projects/components/spa/project-creation";
import {
  canEditProjectCreation,
  evaluateProjectCreation,
  initialProjectCreationPhase,
  type ProjectCreationPhase,
} from "@/features/projects/components/spa/project-creation-interaction";
import type { ProjectCreateValues } from "@/features/projects/types";
import {
  createProjectCreateInputSchema,
  PROJECT_LOCATION_MAX_LENGTH,
  PROJECT_NAME_MAX_LENGTH,
  PROJECT_WELCOME_MAX_LENGTH,
} from "@/features/projects/validation-schemas";
import { useNotifications } from "@/features/shell/components/notifications";
import { useHydrated } from "@/hooks/use-hydrated";
import { useRouter } from "@/lib/i18n/routing";
import { getORPCErrorPresentation } from "@/lib/orpc/error-message";
import { orpcQuery } from "@/lib/orpc/orpc";
import { useApiErrorText } from "@/lib/orpc/use-api-error-text";
import {
  readBrowserPreference,
  writePreference,
} from "@/lib/ui-preferences/browser";
import { shellPanelPreference } from "@/lib/ui-preferences/definitions";
import { CountryFlag } from "@/ui-sdk/country-flag";
import { DateField } from "@/ui-sdk/date-field";
import { getEUCountryOptions } from "@/ui-sdk/eu-country-names";

import motion from "@/ui-sdk/motion.module.css";

type Creation = NonNullable<ContextType<typeof ProjectCreation>>;

const mutationKey = ["spa", "create-project"] as const;
const creationMutation = { mutationKey, exact: true } as const;
const projectPane = shellPanelPreference("projects");
const inputClass =
  "min-h-10 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm aria-invalid:border-destructive focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

export function ProjectCreationPanel({ children }: { children: ReactNode }) {
  const creation = use(ProjectCreation);
  return creation?.active ? <CreateProjectForm creation={creation} /> : children;
}

function CreateProjectForm({ creation }: { creation: Creation }) {
  const t = useTranslations("projects.create");
  const locale = useLocale();
  const countries = getEUCountryOptions(locale).flatMap(({ code, label }) =>
    code ? [{ value: code, label }] : [],
  );
  const countryPlaceholder = t("errors.countryRequired");
  const router = useRouter();
  const client = useQueryClient();
  const { show } = useNotifications();
  const errorText = useApiErrorText();
  const hydrated = useHydrated();
  const switchBlocked = useOrganizationSwitchBlocked();
  const form = useRef<HTMLFormElement>(null);
  const operationIdRef = useRef<string | null>(null);
  const [expectedOrganizationId] = useState(creation.organizationId);
  const phaseRef = useRef<ProjectCreationPhase>(initialProjectCreationPhase);
  const [phase, setPhase] = useState<ProjectCreationPhase>(
    initialProjectCreationPhase,
  );
  const [startInvalid, setStartInvalid] = useState(false);
  const [endInvalid, setEndInvalid] = useState(false);
  const { setCloseBlocked } = creation;
  const pendingWrite = useIsMutating(creationMutation) > 0;
  const create = useMutation(
    orpcQuery.projects.create.mutationOptions({ mutationKey }),
  );

  function invalidateProjectLists() {
    void Promise.all(
      [orpcQuery.projects.listHosted.key(), orpcQuery.projects.scopes.key()].map(
        async (queryKey) => client.invalidateQueries({ queryKey }),
      ),
    ).catch((error: unknown) => {
      console.error("Could not invalidate Project lists after creation", {
        error,
      });
    });
  }

  const {
    register,
    control,
    getValues,
    trigger,
    handleSubmit,
    formState: { errors },
  } = useForm<ProjectCreateValues>({
    mode: "onTouched",
    defaultValues: { name: "", location: "", welcomeMessage: "" },
    resolver: zodResolver(
      createProjectCreateInputSchema({
        nameRequired: t("errors.nameRequired"),
        locationRequired: t("errors.locationRequired"),
        countryRequired: countryPlaceholder,
        startDateRequired: t("errors.startDateRequired"),
        endDateRequired: t("errors.endDateRequired"),
        endBeforeStart: t("errors.endBeforeStart"),
        tooLong: (count) => t("errors.tooLong", { count }),
      }),
    ),
  });
  const endDateError =
    startInvalid && errors.endDate?.type === "custom"
      ? undefined
      : errors.endDate?.message;
  const welcome = useWatch({ control, name: "welcomeMessage" }) ?? "";
  const locked = !canEditProjectCreation(phase);
  const fieldsDisabled = !hydrated || locked;
  const submitDisabled =
    evaluateProjectCreation(phase, {
      type: "submit",
      ready: hydrated && !switchBlocked && !pendingWrite,
    }).kind === "refused";

  useLayoutEffect(() => {
    setCloseBlocked(locked);
    return () => setCloseBlocked(false);
  }, [locked, setCloseBlocked]);

  function advance(event: Parameters<typeof evaluateProjectCreation>[1]) {
    const result = evaluateProjectCreation(phaseRef.current, event);
    if (result.kind === "refused") return false;
    phaseRef.current = result.phase;
    if (form.current) setPhase(result.phase);
    return true;
  }

  function submitProject(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const pathname = window.location.pathname;
    const isCurrent = () =>
      form.current &&
      window.location.pathname === pathname &&
      new URLSearchParams(window.location.search).get("panel") === "new";
    const canStartWrite = () =>
      !isOrganizationSwitchBlocked(client) &&
      !client.isMutating(creationMutation);
    if (!isCurrent() || !canEditProjectCreation(phaseRef.current)) return;

    // The date picker keeps the last committed date when typed text is invalid.
    const invalidInput = event.currentTarget.querySelector<HTMLInputElement>(
      'input[data-slot="date-picker-input"]:invalid',
    );
    if (invalidInput) {
      invalidInput.focus();
      return;
    }

    if (!advance({ type: "submit", ready: hydrated && canStartWrite() })) return;

    void handleSubmit(async (values) => {
      if (!isCurrent() || !canStartWrite()) return;
      const operationId = (operationIdRef.current ??= crypto.randomUUID());
      let id: string;
      try {
        ({ id } = await create.mutateAsync({
          ...values,
          expectedOrganizationId,
          operationId,
        }));
      } catch (error) {
        if (getORPCErrorPresentation(error).key === "PROJECT_CREATION_CONFLICT")
          invalidateProjectLists();
        if (isCurrent()) show({ type: "error", title: errorText(error) });
        return;
      }

      advance({ type: "created" });
      invalidateProjectLists();
      if (!(await waitForOrganizationSwitch(client)) || !isCurrent()) return;
      writePreference(projectPane, {
        ...readBrowserPreference(projectPane),
        open: true,
      });
      router.replace(spaProjectPath(id));
      router.refresh();
    })(event)
      .catch((error: unknown) => {
        console.error("Unexpected SPA Project submission failure", { error });
      })
      .finally(() => {
        if (phaseRef.current === "submitting")
          advance({ type: "submissionRejected" });
      });
  }

  return (
    <form
      ref={form}
      id="spa-create-project-form"
      data-testid="spa-create-project-form"
      aria-labelledby="spa-create-project-title"
      aria-busy={locked}
      method="post"
      noValidate
      className="mx-auto grid max-w-lg gap-4 text-sm"
      onSubmit={submitProject}
    >
      <header className="grid gap-1">
        <h2 id="spa-create-project-title" className="text-lg font-semibold">
          {t("title")}
        </h2>
        <p className="text-muted-foreground">{t("description")}</p>
      </header>
      <ProjectField id="name" label={t("name")} error={errors.name?.message}>
        {(props) => (
          <Input
            {...props}
            {...register("name")}
            className={inputClass}
            maxLength={PROJECT_NAME_MAX_LENGTH}
            placeholder={t("namePlaceholder")}
            autoComplete="off"
            disabled={fieldsDisabled}
          />
        )}
      </ProjectField>
      <ProjectField
        id="location"
        label={t("location")}
        error={errors.location?.message}
      >
        {(props) => (
          <Input
            {...props}
            {...register("location")}
            className={inputClass}
            maxLength={PROJECT_LOCATION_MAX_LENGTH}
            placeholder={t("locationPlaceholder")}
            autoComplete="address-level2"
            disabled={fieldsDisabled}
          />
        )}
      </ProjectField>
      <ProjectField
        id="country"
        label={t("country")}
        error={errors.country?.message}
      >
        {(props) => (
          <Controller
            control={control}
            name="country"
            render={({ field }) => (
              <Select<EUCountryCode>
                items={countries}
                value={field.value ?? null}
                placeholder={countryPlaceholder}
                disabled={fieldsDisabled}
                onValueChange={field.onChange}
              >
                <SelectTrigger
                  {...props}
                  ref={field.ref}
                  onBlur={field.onBlur}
                  className={`${inputClass} flex items-center justify-between gap-2 text-start`}
                >
                  <SelectValue className="inline-flex min-w-0 items-center gap-2">
                    {({ label }) => (
                      <>
                        {field.value && <CountryFlag code={field.value} />}
                        <span className="truncate">
                          {label || countryPlaceholder}
                        </span>
                      </>
                    )}
                  </SelectValue>
                  <ChevronDownIcon
                    aria-hidden
                    className="size-4 shrink-0 text-muted-foreground"
                  />
                </SelectTrigger>
                <SelectContent
                  className={`${motion.popup} z-50 max-h-(--available-height) min-w-(--anchor-width) overflow-y-auto rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg`}
                >
                  {countries.map(({ value, label }) => (
                    <SelectItem
                      key={value}
                      value={value}
                      label={label}
                      data-testid={`spa-country-option-${value}`}
                      className="flex items-center gap-2 rounded-md px-2.5 py-2 text-sm select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground data-selected:font-semibold"
                    >
                      <CountryFlag code={value} />
                      <span className="truncate">{label}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        )}
      </ProjectField>
      <div className="@container grid gap-3">
        <div className="grid gap-3 @xs:grid-cols-2">
          {(["startDate", "endDate"] as const).map((name) => {
            const isStart = name === "startDate";
            const invalid = isStart ? startInvalid : endInvalid;
            const schemaError = isStart
              ? errors.startDate?.message
              : endDateError;
            return (
              <ProjectField
                key={name}
                id={isStart ? "start" : "end"}
                label={t(name)}
                errorKind={invalid ? "date-parse" : undefined}
                error={invalid ? t("errors.invalidDate") : schemaError}
              >
                {(props) => (
                  <Controller
                    control={control}
                    name={name}
                    render={({ field }) => (
                      <DateField
                        inputProps={{
                          ...props,
                          ref: field.ref,
                          onBlur: field.onBlur,
                        }}
                        testId={props["data-testid"]}
                        disabled={fieldsDisabled}
                        value={field.value ?? null}
                        onChange={(value) => {
                          field.onChange(value);
                          if (isStart && getValues("endDate"))
                            void trigger("endDate");
                        }}
                        onParseErrorChange={
                          isStart ? setStartInvalid : setEndInvalid
                        }
                      />
                    )}
                  />
                )}
              </ProjectField>
            );
          })}
        </div>
        <p className="text-xs text-muted-foreground">{t("scheduleHint")}</p>
      </div>
      <ProjectField
        id="welcome"
        label={t("welcomeMessage")}
        error={errors.welcomeMessage?.message}
        required={false}
        hint={t("welcomeHint")}
      >
        {(props) => (
          <Textarea
            {...props}
            {...register("welcomeMessage")}
            className={inputClass}
            rows={3}
            maxLength={PROJECT_WELCOME_MAX_LENGTH}
            placeholder={t("welcomePlaceholder")}
            disabled={fieldsDisabled}
          />
        )}
      </ProjectField>
      <p className="-mt-2 text-xs text-muted-foreground">
        {t("charactersLeft", {
          count: PROJECT_WELCOME_MAX_LENGTH - welcome.length,
        })}
      </p>
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          className={
            createProjectActionClass + "border border-border hover:bg-accent"
          }
          data-testid="spa-cancel-project"
          disabled={fieldsDisabled}
          onClick={creation.close}
        >
          {t("cancel")}
        </Button>
        <Button
          type="submit"
          className={createProjectPrimaryClass}
          data-testid="spa-create-project"
          disabled={submitDisabled}
        >
          {locked && (
            <LoaderCircleIcon
              aria-hidden
              className="size-4 motion-safe:animate-spin"
            />
          )}
          {t(locked ? "creating" : "submit")}
        </Button>
      </div>
    </form>
  );
}

type FieldControlProps = {
  id: string;
  "data-testid": string;
  "aria-invalid": true | undefined;
  "aria-required": boolean;
  "aria-describedby": string | undefined;
};

function ProjectField({
  id,
  label,
  error,
  errorKind,
  required = true,
  hint,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  errorKind?: "date-parse";
  required?: boolean;
  hint?: string;
  children: (props: FieldControlProps) => ReactNode;
}) {
  const controlId = `spa-project-create-${id}`;
  const hintId = hint ? `${controlId}-hint` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  return (
    <Field invalid={error ? true : undefined} className="grid gap-1.5">
      <FieldLabel htmlFor={controlId} className="font-medium">
        {label}{" "}
        {required && (
          <span aria-hidden className="text-destructive">
            *
          </span>
        )}
      </FieldLabel>
      {children({
        id: controlId,
        "data-testid": controlId,
        "aria-invalid": error ? true : undefined,
        "aria-required": required,
        "aria-describedby":
          [hintId, errorId].filter(Boolean).join(" ") || undefined,
      })}
      {hint && (
        <FieldDescription id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </FieldDescription>
      )}
      {error && (
        <FieldError
          match
          id={errorId}
          data-error-kind={errorKind}
          className="text-xs text-destructive"
        >
          {error}
        </FieldError>
      )}
    </Field>
  );
}
