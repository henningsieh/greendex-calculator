"use client";

import { useTranslations } from "@greendex/i18n/client";
import { Button } from "@ui-sdk/react/button";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@ui-sdk/react/dialog";
import { XIcon } from "lucide-react";
import {
  createContext,
  use,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";

import type { AppHref } from "@/app/routes";
import { useRouter } from "@/lib/i18n/routing";

interface ConfirmationPresentation {
  title: string;
  description?: string;
  body?: ReactNode;
  confirmText?: string;
  cancelText?: string;
  closeText?: string;
  intent?: "normal" | "destructive";
  returnFocus?: HTMLElement | (() => HTMLElement | null);
}

type ConfirmationAction =
  | { onConfirm: (payload: FormData) => void | Promise<void>; href?: never }
  | { href: AppHref; onConfirm?: never }
  | { href?: never; onConfirm?: never };

export type ConfirmationOptions = ConfirmationPresentation & ConfirmationAction;

type ConfirmationDecision = false | FormData;

interface ConfirmationRequest {
  options: ConfirmationOptions;
  resolve: (decision: boolean) => void;
  returnFocus: () => HTMLElement | null;
  dispose: () => void;
  decision?: ConfirmationDecision;
}

const ConfirmationContext = createContext<
  ((options: ConfirmationOptions, signal: AbortSignal) => Promise<boolean>) | null
>(null);

export function useConfirmation() {
  const confirm = use(ConfirmationContext);
  if (!confirm) throw new Error("Missing SPA confirmation provider");
  const owner = useRef<AbortController | null>(null);
  useLayoutEffect(() => {
    const controller = new AbortController();
    owner.current = controller;
    return () => controller.abort();
  }, []);
  return useCallback(
    (options: ConfirmationOptions) => {
      const signal = owner.current?.signal;
      return signal ? confirm(options, signal) : Promise.resolve(false);
    },
    [confirm],
  );
}

export function ConfirmationTrigger({
  confirmation,
  ...buttonProps
}: Omit<ComponentProps<typeof Button>, "onClick" | "render" | "type"> & {
  confirmation: ConfirmationOptions;
}) {
  const confirm = useConfirmation();
  return (
    <Button
      {...buttonProps}
      type="button"
      aria-haspopup="dialog"
      onClick={(event) => {
        void confirm({
          ...confirmation,
          returnFocus: confirmation.returnFocus ?? event.currentTarget,
        });
      }}
    />
  );
}

export function ConfirmationProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pending = useRef<ConfirmationRequest | null>(null);
  const [dialog, setDialog] = useState<{
    request: ConfirmationRequest;
    open: boolean;
  } | null>(null);
  const confirm = useCallback(
    (options: ConfirmationOptions, signal: AbortSignal) => {
      if (pending.current || signal.aborted) return Promise.resolve(false);
      const invoker = document.activeElement;
      const focus = options.returnFocus;
      return new Promise<boolean>((resolve) => {
        function abort() {
          request.decision = false;
          setDialog(null);
        }
        const request: ConfirmationRequest = {
          options,
          resolve,
          returnFocus: () => {
            const element =
              typeof focus === "function" ? focus() : (focus ?? invoker);
            return element instanceof HTMLElement && element.isConnected
              ? element
              : null;
          },
          dispose: () => signal.removeEventListener("abort", abort),
        };
        signal.addEventListener("abort", abort, { once: true });
        pending.current = request;
        setDialog({ request, open: true });
      });
    },
    [],
  );

  function close(decision: ConfirmationDecision) {
    const request = pending.current;
    if (!request || request.decision !== undefined) return;
    request.decision = decision;
    setDialog({ request, open: false });
  }

  useLayoutEffect(
    () => () => {
      const request = pending.current;
      pending.current = null;
      request?.dispose();
      request?.resolve(false);
    },
    [],
  );

  useLayoutEffect(() => {
    const request = pending.current;
    if (dialog !== null || request?.decision === undefined) return;
    pending.current = null;
    request.dispose();
    const { decision, options } = request;
    request.resolve(decision !== false);
    if (decision === false) return;
    // Run actions outside the commit and do not tie the decision to their completion.
    if (options.onConfirm) {
      const execute = options.onConfirm;
      void Promise.resolve()
        .then(() => execute(decision))
        .catch((error: unknown) => window.reportError(error));
    } else if (options.href) {
      const href = options.href;
      queueMicrotask(() => router.push(href));
    }
  }, [dialog, router]);

  return (
    <ConfirmationContext value={confirm}>
      {children}
      <Dialog
        modal
        closeOnOutsidePress
        open={dialog?.open ?? false}
        onOpenChange={(open) => {
          if (!open) close(false);
        }}
        onOpenChangeComplete={(open) => {
          if (!open)
            setDialog((current) => (current?.open === false ? null : current));
        }}
      >
        {dialog && (
          <ConfirmationContent request={dialog.request} onConfirm={close} />
        )}
      </Dialog>
    </ConfirmationContext>
  );
}

const actionClass =
  "h-auto min-h-10 max-w-full cursor-pointer rounded-xl border border-transparent px-4 py-2 text-sm font-medium whitespace-normal wrap-anywhere focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

function ConfirmationContent({
  request,
  onConfirm,
}: {
  request: ConfirmationRequest;
  onConfirm: (payload: FormData) => void;
}) {
  const t = useTranslations("common.confirmDialog");
  const cancel = useRef<HTMLButtonElement>(null);
  const [canSubmit, setCanSubmit] = useState(true);
  const checkValidity = useCallback((form: HTMLFormElement | null) => {
    if (form) setCanSubmit(form.matches(":valid"));
  }, []);
  const { options } = request;
  return (
    <>
      <DialogBackdrop
        data-testid="confirm-dialog-backdrop"
        className="fixed inset-0 bg-black/45"
      />
      <DialogContent
        initialFocus={() => cancel.current}
        finalFocus={request.returnFocus}
        className="fixed inset-x-0 top-0 bottom-(--keyboard-inset,0px) m-auto grid h-fit max-h-[calc(100dvh-var(--keyboard-inset,0px)-2rem)] w-[calc(100%-2rem)] max-w-md gap-4 overflow-auto rounded-2xl border border-border bg-popover p-4 text-popover-foreground shadow-xl sm:p-6"
      >
        <DialogClose
          data-testid="confirm-dialog-close"
          aria-label={options.closeText ?? t("close")}
          className="absolute inset-e-3 top-3 inline-grid size-9 cursor-pointer place-items-center rounded-lg border-transparent bg-transparent text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <XIcon aria-hidden className="size-4" />
        </DialogClose>
        <DialogTitle className="pe-10 text-lg/snug font-semibold wrap-anywhere">
          {options.title}
        </DialogTitle>
        {options.description && (
          <DialogDescription className="text-sm wrap-anywhere text-muted-foreground">
            {options.description}
          </DialogDescription>
        )}
        <form
          ref={checkValidity}
          className="grid min-w-0 gap-4"
          onChange={(event) => checkValidity(event.currentTarget)}
          onSubmit={(event) => {
            event.preventDefault();
            if (event.currentTarget.checkValidity()) {
              onConfirm(new FormData(event.currentTarget));
            }
          }}
        >
          {options.body}
          <div className="flex flex-wrap justify-end gap-2">
            <DialogClose
              ref={cancel}
              data-testid="confirm-dialog-cancel"
              className={`${actionClass} bg-secondary text-secondary-foreground hover:bg-secondary/80`}
            >
              {options.cancelText ?? t("cancel")}
            </DialogClose>
            <Button
              type="submit"
              disabled={!canSubmit}
              data-testid="confirm-dialog-execute"
              data-agent-confirm={options.description ?? options.title}
              className={`${actionClass} disabled:cursor-default disabled:opacity-50 ${options.intent === "destructive" ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : "bg-primary text-primary-foreground hover:bg-primary/90"}`}
            >
              {options.confirmText ?? t("confirm")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </>
  );
}
