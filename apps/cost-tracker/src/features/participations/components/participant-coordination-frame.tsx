"use client";

import { useTranslations } from "@greendex/i18n/client";
import { useRouter } from "next/navigation";
import { createContext, useContext, useRef, useState } from "react";
import type { Dispatch, ReactNode, SetStateAction } from "react";

import type { PageActionTrigger } from "@/components/page-action-bar/types";
import {
  DeferredPageActions,
  ProtectedPageLayout,
} from "@/components/protected-page-layout";
import { Alert, AlertAction, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { ProjectNavigationContext } from "@/features/breadcrumbs/types";
import {
  ParticipantCoordinationActionSkeleton,
  ParticipantCoordinationActions,
  type ParticipantCoordinationAction,
  type ParticipantCoordinationActionResult,
} from "@/features/participations/components/participant-coordination-actions";

type ParticipantDialog = "registered" | "invite" | null;

const ParticipantCoordinationContext = createContext<{
  dialog: ParticipantDialog;
  setDialog: Dispatch<SetStateAction<ParticipantDialog>>;
  finalFocus: () => HTMLElement | null;
} | null>(null);

export function useParticipantCoordination() {
  const context = useContext(ParticipantCoordinationContext);
  if (!context) throw new Error("ParticipantCoordinationFrame is required");
  return context;
}

export function ParticipantCoordinationRetry() {
  const t = useTranslations("participations");
  const router = useRouter();

  return (
    <Alert variant="destructive">
      <AlertTitle>{t("loading.projectParticipationsFailed")}</AlertTitle>
      <AlertAction>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => router.refresh()}
        >
          {t("loading.retry")}
        </Button>
      </AlertAction>
    </Alert>
  );
}

export function ParticipantCoordinationFrame({
  context,
  description,
  action,
  children,
  bodyFallback,
}: {
  context?: ProjectNavigationContext;
  description: string;
  action?:
    | ParticipantCoordinationAction
    | Promise<ParticipantCoordinationActionResult>;
  children: ReactNode;
  bodyFallback?: ReactNode;
}) {
  const [dialog, setDialog] = useState<ParticipantDialog>(null);
  const trigger = useRef<PageActionTrigger>(null);
  const frame = useRef<HTMLDivElement>(null);

  return (
    <ParticipantCoordinationContext.Provider
      value={{
        dialog,
        setDialog,
        finalFocus: () => trigger.current?.() ?? frame.current,
      }}
    >
      <ProtectedPageLayout
        frameProps={{
          "data-testid": "project-participations",
          ref: frame,
          tabIndex: -1,
        }}
        header={{
          page: "participations",
          context,
          description,
          actionBar: action ? (
            <DeferredPageActions
              measure={<ParticipantCoordinationActionSkeleton measureOnly />}
            >
              <ParticipantCoordinationActions
                action={action}
                onTrigger={(element) => {
                  trigger.current = element;
                }}
              />
            </DeferredPageActions>
          ) : undefined,
        }}
        bodyFallback={bodyFallback}
      >
        {children}
      </ProtectedPageLayout>
    </ParticipantCoordinationContext.Provider>
  );
}
