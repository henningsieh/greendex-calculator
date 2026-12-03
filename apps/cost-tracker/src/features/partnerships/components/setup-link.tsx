"use client";

import { type EUCountryCode } from "@greendex/config/eu-countries";
import { useTranslations } from "@greendex/i18n/client";
import { useDateFormat } from "@greendex/i18n/datetime/client";
import { zodResolver } from "@hookform/resolvers/zod";
import { ORPCError } from "@orpc/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CopyIcon, MailPlusIcon, SearchIcon } from "lucide-react";
import { useDeferredValue, useEffect, useId, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { type z } from "zod";

import { destinationHref, setupLinkPath, shareableEntryUrl } from "@/app/paths";
import { ArchivedActionExplanation } from "@/components/archived-action-explanation";
import { ButtonLink } from "@/components/button-link";
import { EntityCombobox } from "@/components/entity-combobox";
import { EntityIcon } from "@/components/entity-icon";
import {
  ErrorPresentation,
  ErrorReason,
  FieldErrorMessage,
} from "@/components/error-presentation/error-presentation";
import { EUCountrySelector } from "@/components/eu-country-selector";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { env } from "@/env";
import { CheckInbox } from "@/features/authentication/components/check-inbox";
import { InvitationAcceptance } from "@/features/authentication/components/invitation-acceptance";
import { SignOutButton } from "@/features/authentication/components/sign-out-button";
import type {
  OnboardingDecision,
  OnboardingInput,
} from "@/features/authentication/types";
import {
  CreateOrganizationInputSchema,
  OnboardingInputSchema,
} from "@/features/authentication/validation-schemas";
import { slugifyOrganizationName } from "@/features/organizations/slug";
import {
  ORGANIZATION_NAME_MAX_LENGTH,
  ORGANIZATION_NAME_MIN_LENGTH,
} from "@/features/organizations/validation-schemas";
import { CreateSetupLinkInputSchema } from "@/features/partnerships/validation-schemas";
import type { HostedProjectOption } from "@/features/projects/types";
import { authClient } from "@/lib/auth-client";
import { useRouter } from "@/lib/i18n/routing";
import { getSafeErrorSituation } from "@/lib/orpc/error-contract";
import { createSituationErrors } from "@/lib/orpc/errors";
import { orpc, orpcQuery } from "@/lib/orpc/orpc";

type SetupLinkFormValues = z.infer<typeof CreateSetupLinkInputSchema>;

interface SetupFeedback {
  error: unknown;
}

function SetupStatus({ error }: SetupFeedback) {
  const t = useTranslations("partnerships.setup");
  return (
    <Alert variant="destructive">
      <AlertTitle>{t("partnerSetup")}</AlertTitle>
      <AlertDescription>
        <ErrorPresentation error={error} />
      </AlertDescription>
    </Alert>
  );
}

function useRefreshSetupLinks() {
  const client = useQueryClient();
  return () =>
    client.invalidateQueries({
      queryKey: orpcQuery.projectPartnerships.listSetupLinks.key({
        type: "query",
      }),
    });
}

export function SetupLinkForm({
  projects,
  initialProjectId,
}: {
  projects: readonly HostedProjectOption[];
  /**
   * Preselects the Hosted Project when the dialog was opened in context.
   * A preselected Project is the caller's context, not a choice, so the
   * picker locks itself for as long as this value is supplied.
   */
  initialProjectId?: SetupLinkFormValues["projectId"];
}) {
  const projectLocked = initialProjectId !== undefined;
  const t = useTranslations("partnerships.setup");
  const refreshLinks = useRefreshSetupLinks();
  const formId = useId();
  const form = useForm<SetupLinkFormValues>({
    resolver: zodResolver(CreateSetupLinkInputSchema),
    defaultValues: { projectId: initialProjectId ?? "", recipientEmail: "" },
    mode: "onTouched",
  });
  const pending = form.formState.isSubmitting;
  const [link, setLink] = useState("");
  const [error, setError] = useState<React.ReactNode>("");

  async function create(values: SetupLinkFormValues) {
    setLink("");
    setError("");
    try {
      const result = await orpc.projectPartnerships.createSetupLink(values);
      setLink(
        shareableEntryUrl(
          setupLinkPath(result.id),
          result.secret,
          env.NEXT_PUBLIC_BASE_URL,
        ),
      );
      await refreshLinks();
    } catch (cause) {
      setError(<ErrorPresentation error={cause} />);
    }
  }

  return (
    <div className="space-y-5">
      <form
        id={formId}
        noValidate
        className="grid gap-4"
        onSubmit={form.handleSubmit(create)}
      >
        <Controller
          control={form.control}
          name="projectId"
          render={({ field, fieldState }) => (
            <Field
              data-invalid={fieldState.invalid}
              data-testid="hosted-project-picker"
            >
              <FieldLabel htmlFor="setup-hosted-project">
                {t("hostedProject")}
              </FieldLabel>
              <EntityCombobox
                id="setup-hosted-project"
                aria-describedby={
                  fieldState.invalid ? "setup-project-error" : undefined
                }
                aria-invalid={fieldState.invalid}
                label={t("hostedProject")}
                value={field.value}
                onChange={field.onChange}
                preload={projects}
                disabled={pending || projectLocked}
              />
              {fieldState.invalid && (
                <FieldError id="setup-project-error">
                  <FieldErrorMessage message={fieldState.error?.message} />
                </FieldError>
              )}
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="recipientEmail"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="setup-email">{t("recipientEmail")}</FieldLabel>
              <Input
                {...field}
                id="setup-email"
                data-testid="setup-email"
                aria-invalid={fieldState.invalid}
                aria-describedby={
                  fieldState.invalid ? "setup-email-error" : undefined
                }
                type="email"
                autoComplete="email"
                spellCheck={false}
                disabled={pending}
              />
              {fieldState.invalid && (
                <FieldError id="setup-email-error">
                  <FieldErrorMessage message={fieldState.error?.message} />
                </FieldError>
              )}
            </Field>
          )}
        />
      </form>
      {error && <div role="alert">{error}</div>}
      {link && (
        <div className="space-y-2">
          <Label htmlFor="recipient-link">{t("recipientLink")}</Label>
          <div className="flex items-center gap-2">
            <output
              id="recipient-link"
              data-testid="recipient-link"
              className="min-w-0 flex-1 rounded-xl border bg-muted/50 px-3 py-2 text-sm break-all text-muted-foreground select-all"
            >
              {link}
            </output>
            <Button
              data-testid="copy-setup-link"
              type="button"
              variant="outline"
              size="icon"
              aria-label={t("copy")}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(link);
                  toast.add({ title: t("copied"), type: "success" });
                } catch {
                  setError(t("copyError"));
                }
              }}
            >
              <CopyIcon />
            </Button>
          </div>
        </div>
      )}
      <DialogFooter className="flex-row justify-end">
        <DialogClose
          render={<Button disabled={pending} type="button" variant="outline" />}
        >
          {t("cancel")}
        </DialogClose>
        <Button
          data-testid="create-setup-link"
          disabled={pending}
          type="submit"
          form={formId}
        >
          {pending ? t("creatingLink") : t("createLink")}
        </Button>
      </DialogFooter>
    </div>
  );
}

export function SetupLinkList() {
  const t = useTranslations("partnerships.setup");
  const dateFormat = useDateFormat();
  const refreshLinks = useRefreshSetupLinks();
  const existingLinks = useQuery(
    orpcQuery.projectPartnerships.listSetupLinks.queryOptions({
      meta: { costTrackerORPC: true },
    }),
  );
  const [closingId, setClosingId] = useState<string>();
  const [error, setError] = useState<React.ReactNode>("");
  const [filter, setFilter] = useState("");
  const deferredFilter = useDeferredValue(filter.trim().toLowerCase());

  async function closeLink(id: string) {
    setError("");
    setClosingId(id);
    try {
      await orpc.projectPartnerships.disableSetupLink({ id });
      await refreshLinks();
    } catch (cause) {
      setError(<ErrorPresentation error={cause} />);
    } finally {
      setClosingId(undefined);
    }
  }

  const links = existingLinks.data ?? [];
  const openCount = links.filter(
    (link) => link.enabled && !link.consumedAt && !link.expired,
  ).length;
  const visible = deferredFilter
    ? links.filter(
        (link) =>
          link.projectName.toLowerCase().includes(deferredFilter) ||
          link.recipientEmail.toLowerCase().includes(deferredFilter),
      )
    : links;

  function linkStatus(link: (typeof links)[number]) {
    if (!link.enabled) return t("closed");
    if (link.consumedAt) return t("used");
    if (link.expired) return t("expired");
    return t("open");
  }

  function linkStatusKey(link: (typeof links)[number]) {
    if (!link.enabled) return "closed" as const;
    if (link.consumedAt) return "used" as const;
    if (link.expired) return "expired" as const;
    return "open" as const;
  }

  return (
    <section
      data-testid="setup-links"
      aria-label={t("existingLinks")}
      className="space-y-4"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl">{t("existingLinks")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("existingLinksHint")}
          </p>
        </div>
        {links.length > 0 && (
          <div className="grid gap-2">
            <Label className="sr-only" htmlFor="invitation-filter">
              {t("searchLabel")}
            </Label>
            <div className="relative">
              <SearchIcon
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                /* eslint-disable-next-line shadcn/no-restyle -- Search icon overlay requires matching input inset. */
                className="w-full pl-9 sm:w-64"
                id="invitation-filter"
                onChange={(event) => setFilter(event.target.value)}
                placeholder={t("searchPlaceholder")}
                type="search"
                value={filter}
              />
            </div>
          </div>
        )}
      </div>
      {error && <div role="alert">{error}</div>}
      {existingLinks.isPending ? (
        <output>{t("loading")}</output>
      ) : existingLinks.isError ? (
        <Alert variant="destructive">
          <AlertTitle>{t("loadError")}</AlertTitle>
          <AlertDescription>
            {<ErrorPresentation error={existingLinks.error} />}
          </AlertDescription>
          <Button
            type="button"
            variant="outline"
            onClick={() => void existingLinks.refetch()}
          >
            {t("retry")}
          </Button>
        </Alert>
      ) : links.length === 0 ? (
        <p className="rounded-2xl border p-8 text-center text-muted-foreground">
          {t("empty")}
        </p>
      ) : visible.length === 0 ? (
        <p className="rounded-2xl border p-8 text-center text-muted-foreground">
          {t("emptySearch")}
        </p>
      ) : (
        <Card>
          <CardHeader>
            <div className="flex justify-end">
              <Badge variant="ember-pill">
                {t("openSummary", { count: openCount })}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="px-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("invitationColumn")}</TableHead>
                  <TableHead>{t("status")}</TableHead>
                  <TableHead>{t("expires")}</TableHead>
                  <TableHead className="text-right">{t("action")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((existing) => {
                  const status = linkStatusKey(existing);
                  return (
                    <TableRow key={existing.id} data-setup-link-id={existing.id}>
                      <TableCell>
                        <p className="font-medium">{existing.projectName}</p>
                        <p className="text-sm text-muted-foreground">
                          {existing.recipientEmail}
                        </p>
                      </TableCell>
                      <TableCell data-link-status={status}>
                        <Badge
                          variant={
                            status === "open"
                              ? "status-pass"
                              : status === "expired"
                                ? "destructive"
                                : "secondary"
                          }
                        >
                          {linkStatus(existing)}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {dateFormat.format(existing.expiresAt, "date.medium")}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          data-testid="close-setup-link"
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={
                            !existing.enabled ||
                            !!closingId ||
                            existing.costTrackerArchived
                          }
                          onClick={() => void closeLink(existing.id)}
                        >
                          {closingId === existing.id
                            ? t("closing")
                            : t("closeLink")}
                        </Button>
                        {existing.costTrackerArchived && (
                          <ArchivedActionExplanation />
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </section>
  );
}

export function CreateSetupLinkDialog({
  finalFocus,
  projects,
  projectId,
  tone = "primary",
  open: controlledOpen,
  onOpenChange,
  showTrigger = true,
}: {
  finalFocus?: () => HTMLElement | null;
  projects: readonly HostedProjectOption[];
  /** Preselects the Hosted Project when the dialog was opened in context. */
  projectId?: SetupLinkFormValues["projectId"];
  /**
   * Secondary contexts (a card that already has a primary action) render
   * the opener as outline so it never competes with the view's action.
   */
  tone?: "primary" | "secondary";
  /** Controlled mode: the caller (e.g. an overflow menu item) opens the dialog. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Hide the built-in trigger when the caller opens the dialog itself. */
  showTrigger?: boolean;
}) {
  const t = useTranslations("partnerships.setup");
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;

  return (
    <Dialog onOpenChange={setOpen} open={open}>
      {showTrigger ? (
        <DialogTrigger
          data-testid="new-setup-link"
          render={
            <Button
              type="button"
              size={tone === "secondary" ? "sm" : "default"}
              variant={tone === "secondary" ? "outline" : "default"}
            />
          }
        >
          <MailPlusIcon aria-hidden="true" />
          {t("invite")}…
        </DialogTrigger>
      ) : null}
      <DialogContent
        finalFocus={finalFocus}
        data-testid="setup-link-creator"
        className="sm:max-w-lg"
      >
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        {/* The dialog mounts its content per open, so the form seeds itself
            from the caller's context without a remount key. */}
        <SetupLinkForm initialProjectId={projectId} projects={projects} />
      </DialogContent>
    </Dialog>
  );
}

type RecoveryCheckpoint = NonNullable<OnboardingInput["setupRecovery"]>;

function readRecovery(key: string): RecoveryCheckpoint | undefined {
  const raw = localStorage.getItem(key);
  return raw
    ? OnboardingInputSchema.shape.setupRecovery.parse(JSON.parse(raw))
    : undefined;
}

type SetupChoice =
  | { kind: "new"; name: string; country: EUCountryCode | "" }
  | { kind: "existing"; organizationId: string };
type ChoiceDecision = Extract<
  OnboardingDecision,
  { nextStep: "choose-organization" }
>;

function SetupOrganizationForm({
  decision,
  pending,
  onConsume,
}: {
  decision: ChoiceDecision;
  pending: boolean;
  onConsume: (choice: SetupChoice) => Promise<void>;
}) {
  const t = useTranslations("partnerships.setup");
  const create = decision.availableActions.some(
    (action) => action.kind === "create-organization",
  );
  const owned = [...decision.availableActions].find(
    (action) => action.kind === "choose-owned-organization",
  );
  const [kind, setKind] = useState<"new" | "existing">(
    create ? "new" : "existing",
  );
  const [name, setName] = useState("");
  const [country, setCountry] = useState<EUCountryCode | "">("");
  const [organizationId, setOrganizationId] = useState("");
  const existing = !create || kind === "existing";
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void onConsume(
          existing
            ? { kind: "existing", organizationId }
            : { kind: "new", name, country },
        );
      }}
    >
      <FieldGroup>
        {create && owned && (
          <fieldset disabled={pending} className="flex flex-col gap-3">
            <legend>{t("chooseOrganization")}</legend>
            <label>
              <input
                type="radio"
                name="setup-kind"
                checked={!existing}
                onChange={() => setKind("new")}
              />{" "}
              {t("newOrganization")}
            </label>
            <label>
              <input
                type="radio"
                name="setup-kind"
                checked={existing}
                data-testid="setup-existing-organization"
                onChange={() => setKind("existing")}
              />{" "}
              {t("existingOrganization")}
            </label>
          </fieldset>
        )}
        {existing && owned ? (
          <Field data-testid="setup-organization-picker">
            <FieldLabel>{t("organization")}</FieldLabel>
            <EntityCombobox
              label={t("organization")}
              disabled={pending}
              value={organizationId}
              onChange={setOrganizationId}
              preload={owned.organizations}
            />
          </Field>
        ) : (
          <>
            <Field>
              <FieldLabel htmlFor="setup-name">
                {t("newOrganizationName")}
              </FieldLabel>
              <Input
                id="setup-name"
                data-testid="setup-name"
                disabled={pending}
                maxLength={ORGANIZATION_NAME_MAX_LENGTH}
                minLength={ORGANIZATION_NAME_MIN_LENGTH}
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="setup-country">
                {t("organizationCountry")}
              </FieldLabel>
              <EUCountrySelector
                aria-required="true"
                id="setup-country"
                data-testid="setup-country"
                disabled={pending}
                value={country}
                onValueChange={setCountry}
              />
            </Field>
          </>
        )}
        <Button
          data-testid="complete-setup"
          disabled={
            pending ||
            (existing
              ? !organizationId
              : !slugifyOrganizationName(name) || !country)
          }
          type="submit"
        >
          {pending ? t("completing") : t("complete")}
        </Button>
      </FieldGroup>
    </form>
  );
}

function SetupOrganizationAccess({
  decision,
  pending,
  returnTo,
  select,
  error,
}: {
  decision: OnboardingDecision | undefined;
  pending: boolean;
  returnTo: string;
  select: (id: string) => Promise<void>;
  error: SetupFeedback | undefined;
}) {
  const t = useTranslations("partnerships.setup");
  return decision?.nextStep === "select-organization" ? (
    <>
      <Alert variant="info" data-relationship="project-partnership">
        <AlertTitle>{t("created")}</AlertTitle>
        <AlertDescription>{t("selectOrganization")}</AlertDescription>
      </Alert>
      {decision.availableActions[0].organizations.map((organization) => (
        <Button
          data-testid={`use-setup-organization-${organization.id}`}
          key={organization.id}
          disabled={pending}
          onClick={() => void select(organization.id)}
        >
          {t("useOrganization")}
        </Button>
      ))}
    </>
  ) : decision?.nextStep === "continue" ? (
    <ButtonLink
      prefetch={false}
      href={destinationHref(decision.availableActions[0].destination)}
      icon={<EntityIcon entity="project" className="size-4" />}
      testId="open-partner-project"
    >
      {t("openPartnerProject")}
    </ButtonLink>
  ) : decision?.nextStep === "authenticate" ? (
    <ButtonLink
      href={`/login?next=${encodeURIComponent(decision.availableActions[0].returnTo ?? returnTo)}`}
      icon={<EntityIcon entity="account" className="size-4" />}
    >
      {t("signIn")}
    </ButtonLink>
  ) : !error ? (
    <output>{t("checking")}</output>
  ) : null;
}

export function SetupLinkRecipient({
  id,
  secret,
  userId,
}: {
  id: string;
  secret?: string;
  userId: string;
}) {
  const router = useRouter();
  const t = useTranslations("partnerships.setup");
  const [rejectedOrganization, setRejectedOrganization] = useState<string>();
  const queryClient = useQueryClient();
  const [decision, setDecision] = useState<OnboardingDecision>();
  const [error, setError] = useState<SetupFeedback>();
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const recovery = useRef<RecoveryCheckpoint | undefined>(undefined);
  const [recoverySnapshot, setRecoverySnapshot] = useState<RecoveryCheckpoint>();
  const recoveryKey = `partner-setup:${userId}:${id}`;
  const returnTo = `/setup-links/${id}${secret ? `?secret=${encodeURIComponent(secret)}` : ""}`;

  function retain(checkpoint: RecoveryCheckpoint) {
    // This checkpoint prevents duplicate mutations after uncertain responses. It grants no actions.
    localStorage.setItem(recoveryKey, JSON.stringify(checkpoint));
    recovery.current = checkpoint;
    setRecoverySnapshot(checkpoint);
  }

  async function resolve() {
    const next = await orpc.authentication.onboardingNextStep({
      returnTo,
      setupRecovery: recovery.current,
    });
    setDecision(next);
    return next;
  }

  useEffect(() => {
    let active = true;
    try {
      recovery.current = readRecovery(recoveryKey);
    } catch {
      recovery.current = { phase: "creating" };
    }
    void orpc.authentication
      .onboardingNextStep({ returnTo, setupRecovery: recovery.current })
      .then((next) => {
        if (active) {
          setRecoverySnapshot(recovery.current);
          setDecision(next);
        }
      })
      .catch((cause: unknown) => {
        if (active) {
          setRecoverySnapshot(recovery.current);
          setError({ error: cause });
        }
      });
    return () => {
      active = false;
    };
  }, [recoveryKey, returnTo]);

  async function bind(next: OnboardingDecision) {
    if (next.nextStep !== "bind-partnership" || !secret) return;
    await orpc.projectPartnerships.consumeSetupLink({
      id,
      secret,
      organizationId: next.availableActions[0].organizationId,
    });
    await resolve();
  }

  async function consume(choice?: SetupChoice) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError(undefined);
    try {
      let next = await resolve();
      if (next.nextStep === "choose-organization" && choice) {
        if (choice.kind === "new") {
          if (
            !next.availableActions.some(
              (action) => action.kind === "create-organization",
            )
          )
            return;
          const input = CreateOrganizationInputSchema.safeParse({
            name: choice.name.trim(),
            slug: slugifyOrganizationName(choice.name.trim()),
            country: choice.country,
          });
          if (!input.success) {
            setError({ error: createSituationErrors().badInput() });
            return;
          }
          retain({ phase: "creating" });
          try {
            const created = await orpc.authentication.createOrganization(
              input.data,
            );
            retain({ phase: "created", organizationId: created.organizationId });
          } catch (cause) {
            const reason =
              cause instanceof ORPCError
                ? getSafeErrorSituation(cause)?.reason
                : undefined;
            if (
              reason === "ORGANIZATION_CREATION_DENIED_BEFORE_CREATION" ||
              reason === "ORGANIZATION_SLUG_TAKEN_BEFORE_CREATION" ||
              reason === "ORGANIZATION_NAME_TAKEN_BEFORE_CREATION"
            ) {
              localStorage.removeItem(recoveryKey);
              recovery.current = undefined;
              setRecoverySnapshot(undefined);
            }
            setError({ error: cause });
            await resolve();
            return;
          }
        } else {
          const owned = [...next.availableActions].find(
            (action) => action.kind === "choose-owned-organization",
          );
          if (
            !owned?.organizations.some(
              (organization) => organization.id === choice.organizationId,
            )
          )
            return;
          retain({ phase: "selected", organizationId: choice.organizationId });
        }
        next = await resolve();
      }
      await bind(next);
    } catch (cause) {
      setError({ error: cause });
      // An uncertain binding is inspected on the next explicit retry, never repeated blindly.
      setDecision(undefined);
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  async function recheck() {
    setPending(true);
    setError(undefined);
    try {
      if (
        decision?.nextStep === "setup-recovery" &&
        recovery.current?.phase === "selected"
      )
        retain({ phase: "creating" });
      await resolve();
    } catch (cause) {
      setError({ error: cause });
    } finally {
      setPending(false);
    }
  }

  async function select(organizationId: string) {
    if (decision?.nextStep !== "select-organization" || pending) return;
    setPending(true);
    setError(undefined);
    try {
      const response = await authClient.organization.setActive({
        organizationId,
      });
      if (response.error) throw createSituationErrors().selectOrganization();
      await queryClient.invalidateQueries();
      await resolve();
      router.refresh();
    } catch (cause) {
      setError({ error: cause });
    } finally {
      setPending(false);
    }
  }

  if (decision?.nextStep === "verify-email")
    return (
      <>
        <CheckInbox email={decision.email} />
        <SignOutButton />
      </>
    );

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h1>{t("partnerSetup")}</h1>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-5" aria-busy={pending}>
        <p>{t("continueEmail")}</p>
        {rejectedOrganization && (
          <output data-testid="setup-invitation-rejected">
            {t("invitationRejected", { organization: rejectedOrganization })}
          </output>
        )}
        {decision?.nextStep === "resolve-invitation" ? (
          <InvitationAcceptance
            returnTo={returnTo}
            setupRecovery={recoverySnapshot}
            initialDecision={decision}
            onDecision={setDecision}
            onRejected={setRejectedOrganization}
          />
        ) : decision?.nextStep === "choose-organization" ? (
          <SetupOrganizationForm
            key={JSON.stringify(decision.availableActions)}
            decision={decision}
            pending={pending}
            onConsume={consume}
          />
        ) : decision?.nextStep === "bind-partnership" ? (
          <>
            <Alert variant="info">
              <AlertTitle>{t("retained")}</AlertTitle>
              <AlertDescription>{t("retainedDescription")}</AlertDescription>
            </Alert>
            <Button
              data-testid="retry-retained-setup"
              disabled={pending}
              onClick={() => void consume()}
            >
              {t("retryRetained")}
            </Button>
          </>
        ) : decision?.nextStep === "setup-recovery" ? (
          <>
            <Alert variant="destructive" data-setup-reason={decision.reason}>
              <AlertTitle>{t("partnerSetup")}</AlertTitle>
              <AlertDescription>
                <ErrorReason reason={decision.reason} />
              </AlertDescription>
            </Alert>
            <Button
              data-testid="inspect-setup"
              disabled={pending}
              onClick={recheck}
            >
              {t("inspect")}
            </Button>
          </>
        ) : (
          <SetupOrganizationAccess
            decision={decision}
            pending={pending}
            returnTo={returnTo}
            select={select}
            error={error}
          />
        )}
        {error && (
          <>
            <SetupStatus {...error} />
            <Button
              data-testid="inspect-setup"
              disabled={pending}
              onClick={recheck}
            >
              {t("inspect")}
            </Button>
          </>
        )}
        {decision?.availableActions.some(
          (action) => action.kind === "sign-out",
        ) && <SignOutButton />}
      </CardContent>
    </Card>
  );
}
