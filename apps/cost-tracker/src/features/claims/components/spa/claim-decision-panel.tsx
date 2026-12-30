"use client";

import { useFormatter, useTranslations } from "@greendex/i18n/client";
import { Button } from "@ui-sdk/react/button";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@ui-sdk/react/dialog";
import { Field, FieldError, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Textarea } from "@ui-sdk/react/textarea";
import {
  useEffect,
  useRef,
  useState,
  type RefObject,
  type SubmitEvent,
} from "react";

import {
  claimPanelActions,
  evaluateClaimTransition,
  MAX_CLAIM_REASON_LENGTH,
} from "@/features/claims/claim-lifecycle";
import { ClaimStatusBadge } from "@/features/claims/components/spa/claim-status-badge";
import { decimalUnits } from "@/features/claims/reimbursement";
import type {
  ClaimDecisionInput,
  ClaimPanelAction,
  ClaimStatus,
} from "@/features/claims/types";
import {
  CorrectClaimPaymentInputSchema,
  MarkClaimPaidInputSchema,
  ReviewClaimInputSchema,
} from "@/features/claims/validation-schemas";
import { ErrorPresentation } from "@/lib/orpc/error-presentation";

type AmountError = "required" | "invalid" | "mismatch" | null;
type ReasonAction = "requestCorrection" | "reject" | "correctPayment";
type ReviewTranslator = ReturnType<typeof useTranslations<"claims.review">>;

const actionClass =
  "inline-flex min-h-10 w-full items-center justify-center rounded-xl border px-4 py-2 text-sm font-medium wrap-anywhere focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-default disabled:opacity-50";
const fieldClass =
  "w-full min-w-0 rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

function amountLabel(status: ClaimStatus) {
  if (status === "approved" || status === "paid") return "approvedAmount";
  if (status === "submitted") return "estimatedReimbursement";
  return "lastSubmittedAmount";
}

function reasonActionFor(intent: ClaimPanelAction | null): ReasonAction | null {
  return intent === "requestCorrection" ||
    intent === "reject" ||
    intent === "correctPayment"
    ? intent
    : null;
}

function actionButtonClass(action: ClaimPanelAction) {
  if (action === "approve" || action === "markPaid")
    return `${actionClass} border-primary bg-primary text-primary-foreground hover:bg-primary/90`;
  if (action === "reject")
    return `${actionClass} border-destructive bg-background text-destructive hover:bg-destructive/10`;
  return `${actionClass} border-border bg-background hover:bg-accent`;
}

function amountErrorLabel(error: Exclude<AmountError, null>) {
  if (error === "required") return "paymentAmountRequired";
  if (error === "invalid") return "paymentAmountInvalid";
  return "paymentAmountMismatch";
}

function confirmationDescription(
  t: ReviewTranslator,
  intent: ClaimPanelAction,
  transferAmount: string,
  formattedAmount: string | null,
) {
  if (intent === "markPaid")
    return t("confirmTransfer", { amount: transferAmount });
  if (intent === "reopen") return t("confirmReopen");
  if (intent === "approve")
    return t("confirmApproval", { amount: formattedAmount ?? "" });
  if (intent === "correctPayment") return t("confirmPaymentCorrection");
  if (intent === "requestCorrection") return t("confirmCorrection");
  return t("confirmRejection");
}

function validateDecisionInput({
  intent,
  partnershipId,
  status,
  reason,
  amount,
  reimbursementAmountEur,
}: {
  intent: ClaimPanelAction;
  partnershipId: string;
  status: ClaimStatus;
  reason: string;
  amount: string;
  reimbursementAmountEur: string | null;
}): {
  input: ClaimDecisionInput | null;
  reasonInvalid: boolean;
  amountError: AmountError;
} {
  const input: ClaimDecisionInput = { partnershipId };
  const reasonAction = reasonActionFor(intent);
  let reasonInvalid = false;
  let amountError: AmountError = null;
  if (reasonAction) {
    const schema =
      intent === "correctPayment"
        ? CorrectClaimPaymentInputSchema
        : ReviewClaimInputSchema;
    const parsed = schema.safeParse({ partnershipId, reason });
    reasonInvalid =
      !parsed.success || !parsed.data.reason || reason.trim().length === 0;
    if (parsed.success && parsed.data.reason) input.reason = parsed.data.reason;
  }
  if (intent === "markPaid") {
    const value = amount.trim();
    const parsed = MarkClaimPaidInputSchema.safeParse({
      partnershipId,
      amountEur: value,
    });
    amountError = !value ? "required" : !parsed.success ? "invalid" : null;
    if (parsed.success && value) {
      const units = decimalUnits(value, 2);
      const fullPayment =
        reimbursementAmountEur !== null &&
        units > 0n &&
        units === decimalUnits(reimbursementAmountEur, 2);
      if (
        evaluateClaimTransition(status, "markPaid", { fullPayment }).kind ===
        "refused"
      )
        amountError = "mismatch";
      else input.amountEur = parsed.data.amountEur;
    }
  }
  if (reasonInvalid || amountError)
    return { input: null, reasonInvalid, amountError };
  const decision = evaluateClaimTransition(status, intent, {
    reason: !reasonAction || Boolean(input.reason),
    fullPayment: intent !== "markPaid" || Boolean(input.amountEur),
  });
  return {
    input: decision.kind === "transition" ? input : null,
    reasonInvalid,
    amountError,
  };
}

function DecisionSummary({
  status,
  reimbursementAmountEur,
  formattedAmount,
  correctionReason,
  archived,
  canReview,
}: {
  status: ClaimStatus;
  reimbursementAmountEur: string | null;
  formattedAmount: string | null;
  correctionReason?: string | null;
  archived: boolean;
  canReview: boolean;
}) {
  const t = useTranslations("claims.review");
  return (
    <>
      {formattedAmount && (
        <dl className="grid gap-1 text-sm">
          <dt className="text-muted-foreground">{t(`${amountLabel(status)}`)}</dt>
          <dd
            className="font-mono text-lg font-medium tabular-nums"
            data-amount-eur={reimbursementAmountEur}
            data-testid="claim-decision-amount"
          >
            {formattedAmount}
          </dd>
        </dl>
      )}
      {status === "correction_requested" && correctionReason && (
        <div className="space-y-1 text-sm" data-testid="claim-correction-reason">
          <h3 className="font-medium">{t("history.correction_requested")}</h3>
          <p className="wrap-anywhere text-muted-foreground">
            {correctionReason}
          </p>
        </div>
      )}
      {canReview && archived && (
        <p
          className="text-sm text-muted-foreground"
          data-testid="claim-decisions-archived"
          role="note"
        >
          {t("archivedReadOnly")}
        </p>
      )}
    </>
  );
}

function DecisionActions({
  controls,
  projectName,
  pending,
  onBegin,
}: {
  controls: readonly ClaimPanelAction[];
  projectName: string;
  pending: boolean;
  onBegin: (action: ClaimPanelAction, button: HTMLElement) => void;
}) {
  const t = useTranslations("claims.review");
  if (controls.length === 0) return null;
  return (
    <div className="grid gap-2">
      {controls.map((action) => (
        <Button
          aria-label={t("actionFor", {
            action: t(`actions.${action}`),
            project: projectName,
          })}
          className={actionButtonClass(action)}
          data-testid={`claim-decision-${action}`}
          disabled={pending}
          key={action}
          onClick={(event) => onBegin(action, event.currentTarget)}
          type="button"
        >
          {t(`actions.${action}`)}
        </Button>
      ))}
    </div>
  );
}

function ReasonField({
  action,
  value,
  invalid,
  pending,
  inputRef,
  onChange,
}: {
  action: ReasonAction;
  value: string;
  invalid: boolean;
  pending: boolean;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  onChange: (value: string) => void;
}) {
  const t = useTranslations("claims.review");
  return (
    <Field invalid={invalid || undefined}>
      <FieldLabel className="text-sm font-medium">
        {t(`reasons.${action}`)}
      </FieldLabel>
      <Textarea
        aria-invalid={invalid}
        className={`${fieldClass} min-h-28 resize-y`}
        data-testid={`claim-decision-reason-${action}`}
        disabled={pending}
        maxLength={MAX_CLAIM_REASON_LENGTH}
        name="reason"
        onChange={(event) => onChange(event.currentTarget.value)}
        ref={inputRef}
        required
        value={value}
      />
      {invalid && (
        <FieldError match role="alert">
          {t("reasonInvalid")}
        </FieldError>
      )}
    </Field>
  );
}

function AmountField({
  value,
  error,
  pending,
  inputRef,
  onChange,
}: {
  value: string;
  error: AmountError;
  pending: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  onChange: (value: string) => void;
}) {
  const t = useTranslations("claims.review");
  return (
    <Field invalid={error !== null || undefined}>
      <FieldLabel className="text-sm font-medium">
        {t("paymentAmountLabel")}
      </FieldLabel>
      <Input
        aria-invalid={error !== null}
        autoComplete="off"
        className={`${fieldClass} h-10 font-mono tabular-nums`}
        data-testid="claim-decision-payment-amount"
        disabled={pending}
        inputMode="decimal"
        name="amountEur"
        onChange={(event) => onChange(event.currentTarget.value)}
        ref={inputRef}
        required
        value={value}
      />
      {error && (
        <FieldError
          data-error={error}
          data-testid="claim-decision-payment-error"
          match
          role="alert"
        >
          {t(amountErrorLabel(error))}
        </FieldError>
      )}
    </Field>
  );
}

function DecisionDialog({
  intent,
  pending,
  projectName,
  reimbursementAmountEur,
  formattedAmount,
  reason,
  amount,
  reasonInvalid,
  amountError,
  feedback,
  reasonInput,
  amountInput,
  cancelInput,
  headingRef,
  invokerRef,
  completed,
  onClose,
  onReasonChange,
  onAmountChange,
  onSubmit,
}: {
  intent: ClaimPanelAction | null;
  pending: boolean;
  projectName: string;
  reimbursementAmountEur: string | null;
  formattedAmount: string | null;
  reason: string;
  amount: string;
  reasonInvalid: boolean;
  amountError: AmountError;
  feedback: unknown;
  reasonInput: RefObject<HTMLTextAreaElement | null>;
  amountInput: RefObject<HTMLInputElement | null>;
  cancelInput: RefObject<HTMLButtonElement | null>;
  headingRef: RefObject<HTMLHeadingElement | null>;
  invokerRef: RefObject<HTMLElement | null>;
  completed: RefObject<boolean>;
  onClose: () => void;
  onReasonChange: (value: string) => void;
  onAmountChange: (value: string) => void;
  onSubmit: (event: SubmitEvent<HTMLFormElement>) => void;
}) {
  const t = useTranslations("claims.review");
  const reasonAction = reasonActionFor(intent);
  const amountAction = intent === "markPaid";
  return (
    <Dialog
      dismissible={!pending}
      modal
      onOpenChange={(open, details) => {
        if (open) return;
        if (pending) {
          details.cancel();
          return;
        }
        onClose();
      }}
      open={intent !== null}
    >
      <DialogBackdrop className="fixed inset-0 bg-black/45" />
      {intent && (
        <DialogContent
          className="fixed inset-x-0 top-0 bottom-(--keyboard-inset,0px) m-auto grid h-fit max-h-[calc(100dvh-var(--keyboard-inset,0px)-2rem)] w-[calc(100%-2rem)] max-w-md gap-4 overflow-auto rounded-2xl border border-border bg-popover p-4 text-popover-foreground shadow-xl sm:p-6"
          data-testid="claim-decision-confirmation"
          finalFocus={() =>
            completed.current || !invokerRef.current?.isConnected
              ? headingRef.current
              : invokerRef.current
          }
          initialFocus={() =>
            reasonAction
              ? reasonInput.current
              : amountAction
                ? amountInput.current
                : cancelInput.current
          }
        >
          <DialogTitle className="text-lg/snug font-semibold wrap-anywhere">
            {t(`actions.${intent}`)}
          </DialogTitle>
          <p className="text-sm font-medium wrap-anywhere">{projectName}</p>
          <DialogDescription className="text-sm wrap-anywhere text-muted-foreground">
            {confirmationDescription(
              t,
              intent,
              reimbursementAmountEur ?? "",
              formattedAmount,
            )}
          </DialogDescription>
          <form className="grid min-w-0 gap-4" noValidate onSubmit={onSubmit}>
            {reasonAction && (
              <ReasonField
                action={reasonAction}
                inputRef={reasonInput}
                invalid={reasonInvalid}
                onChange={onReasonChange}
                pending={pending}
                value={reason}
              />
            )}
            {amountAction && (
              <AmountField
                error={amountError}
                inputRef={amountInput}
                onChange={onAmountChange}
                pending={pending}
                value={amount}
              />
            )}
            {feedback !== null && (
              <div
                className="text-sm text-destructive"
                data-testid="claim-decision-error"
                role="alert"
              >
                <ErrorPresentation error={feedback} />
              </div>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <DialogClose
                className="inline-flex min-h-10 items-center justify-center rounded-xl border border-border bg-secondary px-4 py-2 text-sm font-medium text-secondary-foreground hover:bg-secondary/80 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                data-testid="claim-decision-cancel"
                disabled={pending}
                ref={cancelInput}
                type="button"
              >
                {t("cancel")}
              </DialogClose>
              <Button
                aria-busy={pending}
                className="inline-flex min-h-10 items-center justify-center rounded-xl border border-primary bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-50"
                data-testid={`claim-decision-confirm-${intent}`}
                disabled={pending}
                type="submit"
              >
                {t(`actions.${intent}`)}
              </Button>
            </div>
          </form>
        </DialogContent>
      )}
    </Dialog>
  );
}

export function ClaimDecisionPanel({
  partnershipId,
  projectName,
  status,
  reimbursementAmountEur,
  canReview,
  archived,
  correctionReason,
  onDecision,
}: {
  partnershipId: string;
  projectName: string;
  status: ClaimStatus;
  reimbursementAmountEur: string | null;
  canReview: boolean;
  archived: boolean;
  correctionReason?: string | null;
  onDecision: (
    action: ClaimPanelAction,
    input: ClaimDecisionInput,
  ) => Promise<void>;
}) {
  const t = useTranslations("claims.review");
  const format = useFormatter();
  const [intent, setIntent] = useState<ClaimPanelAction | null>(null);
  const [reason, setReason] = useState("");
  const [amount, setAmount] = useState("");
  const [reasonInvalid, setReasonInvalid] = useState(false);
  const [amountError, setAmountError] = useState<AmountError>(null);
  const [feedback, setFeedback] = useState<unknown>(null);
  const [pending, setPending] = useState(false);
  const completed = useRef(false);
  const pendingWrite = useRef(false);
  const invoker = useRef<HTMLElement | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const reasonInput = useRef<HTMLTextAreaElement>(null);
  const amountInput = useRef<HTMLInputElement>(null);
  const cancelInput = useRef<HTMLButtonElement>(null);
  const controls = claimPanelActions(status);
  const formattedAmount =
    reimbursementAmountEur === null
      ? null
      : format.number(Number(reimbursementAmountEur), {
          style: "currency",
          currency: "EUR",
        });

  useEffect(() => {
    if (
      intent &&
      !pendingWrite.current &&
      (!canReview || archived || !controls.includes(intent))
    ) {
      setIntent(null);
      setFeedback(null);
      setReasonInvalid(false);
      setAmountError(null);
    }
  }, [archived, canReview, controls, intent]);

  function begin(action: ClaimPanelAction, button: HTMLElement) {
    if (pendingWrite.current || !canReview || archived) return;
    invoker.current = button;
    completed.current = false;
    setFeedback(null);
    setReasonInvalid(false);
    setAmountError(null);
    if (intent !== action) {
      setReason("");
      setAmount("");
    }
    setIntent(action);
  }

  function closeDialog() {
    setIntent(null);
    setFeedback(null);
    setReasonInvalid(false);
    setAmountError(null);
  }

  async function execute(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !intent ||
      pendingWrite.current ||
      !canReview ||
      archived ||
      !controls.includes(intent)
    )
      return;
    const action = intent;
    const validation = validateDecisionInput({
      intent: action,
      partnershipId,
      status,
      reason,
      amount,
      reimbursementAmountEur,
    });
    setReasonInvalid(validation.reasonInvalid);
    setAmountError(validation.amountError);
    if (!validation.input) return;
    pendingWrite.current = true;
    setPending(true);
    setFeedback(null);
    try {
      await onDecision(action, validation.input);
      completed.current = true;
      setIntent(null);
      setReason("");
      setAmount("");
    } catch (error) {
      setFeedback(error);
    } finally {
      pendingWrite.current = false;
      setPending(false);
    }
  }

  return (
    <section
      aria-labelledby="claim-decision-heading"
      className="space-y-4 rounded-xl border border-border bg-card p-4"
      data-access={canReview ? "ready" : "hidden"}
      data-testid="claim-decision-panel"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          className="text-base font-semibold focus-visible:outline-none"
          data-testid="claim-decision-heading"
          id="claim-decision-heading"
          ref={heading}
          tabIndex={-1}
        >
          {t("decisionTitle")}
        </h2>
        <ClaimStatusBadge status={status} />
      </div>
      <DecisionSummary
        archived={archived}
        canReview={canReview}
        correctionReason={correctionReason}
        formattedAmount={formattedAmount}
        reimbursementAmountEur={reimbursementAmountEur}
        status={status}
      />
      {canReview && !archived && (
        <DecisionActions
          controls={controls}
          onBegin={begin}
          pending={pending}
          projectName={projectName}
        />
      )}
      <DecisionDialog
        amount={amount}
        amountError={amountError}
        amountInput={amountInput}
        cancelInput={cancelInput}
        completed={completed}
        feedback={feedback}
        formattedAmount={formattedAmount}
        headingRef={heading}
        intent={intent}
        invokerRef={invoker}
        onAmountChange={(value) => {
          setAmount(value);
          setAmountError(null);
          setFeedback(null);
        }}
        onClose={closeDialog}
        onReasonChange={(value) => {
          setReason(value);
          setReasonInvalid(false);
          setFeedback(null);
        }}
        onSubmit={execute}
        pending={pending}
        projectName={projectName}
        reason={reason}
        reasonInput={reasonInput}
        reasonInvalid={reasonInvalid}
        reimbursementAmountEur={reimbursementAmountEur}
      />
    </section>
  );
}
