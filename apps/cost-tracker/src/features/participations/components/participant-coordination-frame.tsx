"use client";

import { useTranslations } from "@greendex/i18n/client";
import { LinkIcon, MailPlusIcon } from "lucide-react";
import { createContext, useContext, useState } from "react";
import type { Dispatch, ReactNode, SetStateAction } from "react";

import { AddActionsMenu } from "@/components/add-actions-menu";
import { ProtectedPageLayout } from "@/components/protected-page-layout";
import type { ProjectNavigationContext } from "@/features/breadcrumbs/breadcrumb-routes";
import { ProtectedRouteHeader } from "@/features/breadcrumbs/components/protected-route-header";
import { useReadyOrganizationContext } from "@/features/organizations/organization-switch";

type ParticipantDialog = "registered" | "invite" | null;

const ParticipantCoordinationContext = createContext<{
  dialog: ParticipantDialog;
  setDialog: Dispatch<SetStateAction<ParticipantDialog>>;
} | null>(null);

export function useParticipantCoordination() {
  const context = useContext(ParticipantCoordinationContext);
  if (!context) throw new Error("ParticipantCoordinationFrame is required");
  return context;
}

export function ParticipantCoordinationFrame({
  context,
  description,
  action,
  children,
}: {
  context?: ProjectNavigationContext;
  description: string;
  action?: { userId: string; organizationId: string; archived: boolean };
  children: ReactNode;
}) {
  const t = useTranslations("participations");
  const organization = useReadyOrganizationContext();
  const [dialog, setDialog] = useState<ParticipantDialog>(null);
  const showAction =
    action &&
    organization?.userId === action.userId &&
    organization.organizationId === action.organizationId;

  return (
    <ParticipantCoordinationContext.Provider value={{ dialog, setDialog }}>
      <div data-testid="project-participations">
        <ProtectedPageLayout
          header={
            <ProtectedRouteHeader
              page="participations"
              context={context}
              description={description}
              rightButton={
                showAction ? (
                  <AddActionsMenu
                    compact
                    label={t("surface.addPerson")}
                    testId="participation-actions-menu"
                    disabled={action.archived}
                    items={[
                      {
                        label: t("surface.addRegistered"),
                        testId: "add-registered-person",
                        icon: <LinkIcon aria-hidden="true" />,
                        onSelect: () => setDialog("registered"),
                      },
                      {
                        label: t("surface.inviteEmail"),
                        testId: "invite-person-email",
                        icon: <MailPlusIcon aria-hidden="true" />,
                        onSelect: () => setDialog("invite"),
                      },
                    ]}
                  />
                ) : undefined
              }
            />
          }
        >
          {children}
        </ProtectedPageLayout>
      </div>
    </ParticipantCoordinationContext.Provider>
  );
}
