"use client";

import { useTranslations } from "@greendex/i18n/client";
import { Button } from "@ui-sdk/react/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { LoaderCircleIcon } from "lucide-react";
import {
  useCallback,
  useRef,
  useState,
  useTransition,
  type RefObject,
} from "react";

import { useNotifications } from "@/features/shell/components/notifications";
import { useAccountIdentity } from "@/features/shell/components/spa/account-identity";
import { EditNameSchema } from "@/features/user-settings/validation-schemas";
import { useRouter } from "@/lib/i18n/routing";
import { orpc } from "@/lib/orpc/orpc";

export function useNameDraft() {
  const { name, email, setSavedName } = useAccountIdentity();
  const t = useTranslations("settings");
  const router = useRouter();
  const notifications = useNotifications();
  const [draft, setDraft] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<
    "tooShort" | "tooLong" | "failed" | null
  >(null);
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const request = useRef(false);
  const value = draft ?? name;
  const dirty = value.trim() !== name;
  const pending = submitting || refreshing;

  const change = useCallback((value: string | null) => {
    setDraft(value);
    setFeedback(null);
  }, []);

  async function save() {
    if (!dirty || pending || request.current) return;
    const parsed = EditNameSchema.safeParse({ name: value });
    if (!parsed.success) {
      setFeedback(
        parsed.error.issues[0]?.code === "too_big" ? "tooLong" : "tooShort",
      );
      return;
    }

    request.current = true;
    setSubmitting(true);
    setFeedback(null);
    try {
      await orpc.authentication.updateUser(parsed.data);
      setSavedName(parsed.data.name);
      setDraft(null);
      notifications.show(t("name.success"));
      startRefresh(() => router.refresh());
    } catch {
      setFeedback("failed");
    } finally {
      setSubmitting(false);
      request.current = false;
    }
  }

  return { value, email, dirty, pending, feedback, change, save };
}

const inputClass =
  "min-h-10 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none aria-invalid:border-destructive read-only:bg-muted";
const buttonClass =
  "min-h-10 rounded-lg px-4 py-2 text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50";

export function NameEditor({
  draft,
  cancel,
  inputRef,
  readOnly,
}: {
  draft: ReturnType<typeof useNameDraft>;
  cancel: () => void;
  inputRef: RefObject<HTMLInputElement | null>;
  readOnly: boolean;
}) {
  const t = useTranslations("settings");
  const { value, email, dirty, pending, feedback, change, save } = draft;
  const invalid = feedback === "tooShort" || feedback === "tooLong";
  const editingDisabled = pending || readOnly;

  return (
    <form
      className="grid max-w-lg gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (editingDisabled) return;
        inputRef.current?.focus({ preventScroll: true });
        void save();
      }}
    >
      <Field name="name" invalid={invalid} className="grid gap-1.5">
        <FieldLabel className="text-sm font-medium">{t("name.label")}</FieldLabel>
        <Input
          ref={inputRef}
          autoComplete="name"
          className={inputClass}
          data-testid="spa-settings-name-input"
          readOnly={editingDisabled}
          value={value}
          onValueChange={change}
        />
        <FieldDescription className="text-sm text-muted-foreground">
          {t("name.description")}
        </FieldDescription>
        {invalid && (
          <FieldError
            match
            role="alert"
            className="text-sm text-destructive"
            data-testid="spa-settings-name-validation"
          >
            {t(`spa.name.${feedback}`)}
          </FieldError>
        )}
      </Field>

      <Field className="grid gap-1.5">
        <FieldLabel className="text-sm font-medium">
          {t("name.emailLabel")}
        </FieldLabel>
        <Input
          type="email"
          data-testid="spa-settings-email-input"
          className={inputClass}
          value={email}
          readOnly
        />
        <FieldDescription className="text-sm text-muted-foreground">
          {t("name.emailDescription")}
        </FieldDescription>
      </Field>

      {feedback === "failed" && (
        <p
          role="alert"
          className="text-sm text-destructive"
          data-testid="spa-settings-name-error"
        >
          {t("spa.name.failed")}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          data-testid="spa-settings-save"
          disabled={!dirty || editingDisabled}
          className={`${buttonClass} inline-flex items-center gap-2 bg-primary text-primary-foreground enabled:hover:bg-primary/90`}
        >
          {pending && (
            <LoaderCircleIcon
              aria-hidden
              className="size-4 shrink-0 motion-safe:animate-spin"
            />
          )}
          {t(pending ? "name.saving" : "name.save")}
        </Button>
        <Button
          type="button"
          data-testid="spa-settings-cancel"
          disabled={pending}
          className={`${buttonClass} border border-border enabled:hover:bg-accent`}
          onClick={cancel}
        >
          {t("spa.name.cancel")}
        </Button>
      </div>
      <span className="sr-only" aria-live="polite">
        {pending ? t("name.saving") : ""}
      </span>
    </form>
  );
}
