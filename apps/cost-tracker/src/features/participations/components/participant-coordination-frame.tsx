"use client";

import { useTranslations } from "@greendex/i18n/client";
import { LinkIcon, MailPlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { createContext, useContext, useRef, useState } from "react";
import type { Dispatch, ReactNode, SetStateAction } from "react";

import { PageActionBar } from "@/components/page-action-bar";
import type { PageActionTrigger } from "@/components/page-action-bar/types";
import { ProtectedPageLayout } from "@/components/protected-page-layout";
import { Alert, AlertAction, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { ProjectNavigationContext } from "@/features/breadcrumbs/types";
import { useReadyOrganizationContext } from "@/features/organizations/organization-switch";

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
  action?: { userId: string; organizationId: string; archived: boolean };
  children: ReactNode;
  bodyFallback?: ReactNode;
}) {
  const t = useTranslations("participations");
  const organization = useReadyOrganizationContext();
  const [dialog, setDialog] = useState<ParticipantDialog>(null);
  const trigger = useRef<PageActionTrigger>(null);
  const frame = useRef<HTMLDivElement>(null);
  const showAction =
    action &&
    organization?.userId === action.userId &&
    organization.organizationId === action.organizationId;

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
          actionBar: showAction ? (
            <PageActionBar
              actions={[
                {
                  kind: "command",
                  label: t("surface.addRegistered"),
                  id: "add-registered-person",
                  primary: true,
                  disabled: action.archived,
                  icon: <LinkIcon aria-hidden="true" />,
                  onSelect: (element) => {
                    trigger.current = element;
                    setDialog("registered");
                  },
                },
                {
                  kind: "command",
                  label: t("surface.inviteEmail"),
                  id: "invite-person-email",
                  disabled: action.archived,
                  icon: <MailPlusIcon aria-hidden="true" />,
                  onSelect: (element) => {
                    trigger.current = element;
                    setDialog("invite");
                  },
                },
              ]}
            />
          ) : undefined,
        }}
        bodyFallback={bodyFallback}
      >
        {children}
      </ProtectedPageLayout>
    </ParticipantCoordinationContext.Provider>
  );
}
