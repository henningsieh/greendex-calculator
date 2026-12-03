"use client";

import { useTranslations } from "@greendex/i18n/client";
import { QueryErrorResetBoundary } from "@tanstack/react-query";
import { ErrorBoundary, type FallbackProps } from "react-error-boundary";

import { ButtonLink } from "@/components/button-link";
import { EntityIcon } from "@/components/entity-icon";
import { ErrorPresentation } from "@/components/error-presentation/error-presentation";
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { getORPCRequestErrorMessage } from "@/lib/orpc/error-message";

interface ProjectDataErrorBoundaryProps {
  children: React.ReactNode;
  resource: string;
  fallbackActions?: React.ReactNode;
}

type ProjectDataErrorFallbackProps = FallbackProps & {
  resource: string;
};

function ProjectDataErrorFallback({
  error,
  resetErrorBoundary,
  resource,
}: ProjectDataErrorFallbackProps) {
  const t = useTranslations("shell");
  const errorMessage = getORPCRequestErrorMessage(error);

  return (
    <Alert data-testid="data-error-fallback" variant="destructive">
      <AlertTitle>{t("errorBoundary.unableToLoad", { resource })}</AlertTitle>
      <AlertDescription>
        <ErrorPresentation error={error} />
      </AlertDescription>
      <AlertAction>
        {errorMessage.sessionExpired ? (
          <ButtonLink
            href="/login"
            icon={<EntityIcon entity="account" className="size-4" />}
            testId="project-data-sign-in"
          >
            {t("common.signIn")}
          </ButtonLink>
        ) : (
          <Button
            data-testid="retry-project-data"
            onClick={resetErrorBoundary}
            size="sm"
            type="button"
            variant="outline"
          >
            {t("common.retry")}
          </Button>
        )}
      </AlertAction>
    </Alert>
  );
}

/**
 * Recovers a hydrated Project-data query after a suspense error.
 *
 * The nested QueryErrorResetBoundary clears TanStack Query's error state before
 * react-error-boundary retries rendering the view.
 */
export function ProjectDataErrorBoundary({
  children,
  resource,
  fallbackActions,
}: ProjectDataErrorBoundaryProps) {
  return (
    <QueryErrorResetBoundary>
      {({ reset }) => (
        <ErrorBoundary
          fallbackRender={(props) => (
            <>
              {fallbackActions}
              <ProjectDataErrorFallback {...props} resource={resource} />
            </>
          )}
          onReset={reset}
        >
          {children}
        </ErrorBoundary>
      )}
    </QueryErrorResetBoundary>
  );
}
