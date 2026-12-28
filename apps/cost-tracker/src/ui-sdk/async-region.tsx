"use client";

import { useTranslations } from "@greendex/i18n/client";
import { QueryErrorResetBoundary } from "@tanstack/react-query";
import { Button } from "@ui-sdk/react/button";
import { catchError, type ErrorInfo } from "next/error";
import { Suspense } from "react";
import { ErrorBoundary } from "react-error-boundary";

import { Link } from "@/lib/i18n/routing";
import { getORPCRequestErrorMessage } from "@/lib/orpc/error-message";
import { cn } from "@/lib/utils";

/**
 * Every asynchronous region of the SPA: one Suspense boundary with its fallback
 * and the error boundary that belongs to it. A failed load shows what happened
 * and offers a retry; an expired session offers the sign-in instead.
 */
export function AsyncRegion({
  fallback,
  children,
  recovery = "query",
}: {
  fallback?: React.ReactNode;
  children: React.ReactNode;
  recovery?: "query" | "server";
}) {
  const content =
    fallback === undefined ? (
      children
    ) : (
      <Suspense fallback={fallback}>{children}</Suspense>
    );
  if (recovery === "server")
    return <ServerErrorBoundary>{content}</ServerErrorBoundary>;

  return (
    <QueryErrorResetBoundary>
      {function (controls) {
        return (
          <ErrorBoundary
            onReset={controls.reset}
            fallbackRender={function (props) {
              return (
                <AsyncRegionError
                  error={props.error}
                  onRetry={props.resetErrorBoundary}
                />
              );
            }}
          >
            {content}
          </ErrorBoundary>
        );
      }}
    </QueryErrorResetBoundary>
  );
}

const ServerErrorBoundary = catchError(function ServerFallback(
  _: Record<never, never>,
  { error, retry }: ErrorInfo,
) {
  return <AsyncRegionError error={error} onRetry={retry} />;
});

function AsyncRegionError({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry: () => void;
}) {
  const t = useTranslations("shell");
  const presentation = getORPCRequestErrorMessage(error);

  return (
    <div
      role="alert"
      data-testid="async-region-error"
      className={cn(
        "flex flex-col gap-3 rounded-xl border border-destructive/40 bg-card p-4",
      )}
    >
      <p className="text-sm font-semibold text-card-foreground">
        {t("errorBoundary.unavailable")}
      </p>
      {presentation.sessionExpired ? (
        <Link
          href="/login"
          className="inline-flex w-fit items-center rounded-full border border-border px-3 py-1.5 text-sm font-medium text-foreground hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {t("common.signIn")}
        </Link>
      ) : (
        <Button
          data-testid="async-region-retry"
          onClick={onRetry}
          className="inline-flex w-fit items-center rounded-full bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {t("common.retry")}
        </Button>
      )}
    </div>
  );
}
