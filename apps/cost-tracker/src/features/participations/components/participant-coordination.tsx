"use client";

import { useTranslations } from "@greendex/i18n/client";
import { useDateFormat } from "@greendex/i18n/datetime/client";
import { ORPCError } from "@orpc/client";
import {
  useMutation,
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { LinkIcon, MailPlusIcon } from "lucide-react";
import { useState } from "react";

import { AddActionsMenu } from "@/components/add-actions-menu";
import { ArchivedActionExplanation } from "@/components/archived-action-explanation";
import { CountryValue } from "@/components/country-value";
import { EntityCombobox } from "@/components/entity-combobox";
import { ErrorPresentation } from "@/components/error-presentation/error-presentation";
import { ProtectedPageLayout } from "@/components/protected-page-layout";
import {
  SectionTabs,
  SectionTabsContent,
  SectionTabsList,
  SectionTabsTrigger,
  SectionTabsWrapper,
} from "@/components/section-tabs";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import type { ProjectNavigationContext } from "@/features/breadcrumbs/breadcrumb-routes";
import { ProtectedRouteHeader } from "@/features/breadcrumbs/components/protected-route-header";
import {
  participantEntryDenialMessage,
  useParticipantEntryAccess,
} from "@/features/participant-onboarding/hooks/use-participant-entry-access";
import { JoinedParticipants } from "@/features/participations/components/joined-participants";
import {
  ParticipantInvitations,
  ParticipantRegistrationLinks,
} from "@/features/participations/components/participant-invitation-sections";
import { ReviewTasks } from "@/features/participations/components/participant-review-tasks";
import { ParticipationProjectHeader } from "@/features/participations/components/participation-project-header";
import { PartnerCoordinatorControls } from "@/features/participations/components/partner-coordinator-controls";
import { ProjectArchiveBadge } from "@/features/projects/components/project-status-badge";
import { getSafeErrorSituation } from "@/lib/orpc/error-contract";
import { orpc, orpcQuery } from "@/lib/orpc/orpc";
import type { Outputs } from "@/lib/orpc/router";

/** Copy for a refused Participation creation; the decision itself stays server-side. */
function createFeedback(
  error: unknown,
  t: ReturnType<typeof useTranslations<"participations">>,
) {
  if (
    error instanceof ORPCError &&
    getSafeErrorSituation(error)?.reason === "PARTICIPATION_DUPLICATE"
  ) {
    return {
      title: t("feedback.duplicate"),
      description: <ErrorPresentation error={error} />,
      outcome: "duplicate-review" as const,
    };
  }
  if (error instanceof ORPCError && error.code === "FORBIDDEN")
    return {
      title: t("feedback.accessDenied"),
      description: <ErrorPresentation error={error} />,
      outcome: "access-denied" as const,
    };
  return {
    title: t("feedback.createFailed"),
    description: <ErrorPresentation error={error} />,
    outcome: "create-failed" as const,
  };
}

function removeRefusalFeedback(
  error: unknown,
  t: ReturnType<typeof useTranslations<"participations">>,
) {
  return {
    title: t("feedback.removeFailed"),
    description: <ErrorPresentation error={error} />,
    outcome: "remove-refused" as const,
  };
}

function archivedExplanation(archived: boolean, permitted: boolean) {
  return archived && permitted ? <ArchivedActionExplanation /> : null;
}

function invitationDeliveryFeedback(
  delivery: "sent" | "failed" | "already-issued",
  t: ReturnType<typeof useTranslations<"participations">>,
) {
  return delivery === "sent"
    ? {
        title: t("feedback.invitationSent"),
        description: t("feedback.deliverySucceeded"),
      }
    : delivery === "already-issued"
      ? {
          title: t("feedback.invitationIssued"),
          description: t("feedback.reissueToResend"),
        }
      : {
          title: t("feedback.deliveryFailed"),
          description: t("feedback.deliveryFailedDescription"),
        };
}

function ParticipationTabTriggers({
  counts,
}: {
  counts: Record<
    "participations" | "invitations" | "organizers" | "duplicates",
    number | null | undefined
  >;
}) {
  const t = useTranslations("participations");
  const tabs = [
    "participations",
    "invitations",
    "organizers",
    "duplicates",
  ] as const;
  return (
    <SectionTabsList aria-label={t("page.label")}>
      {tabs.map((item) => (
        <SectionTabsTrigger
          key={item}
          value={item}
          data-testid={`participation-tab-${item}`}
        >
          {t(`surface.tabs.${item}`)}
          {counts[item] != null && (
            <Badge variant="secondary" data-count={counts[item]}>
              {counts[item]}
            </Badge>
          )}
        </SectionTabsTrigger>
      ))}
    </SectionTabsList>
  );
}

function RegisteredParticipantDialog({
  open,
  onClose,
  onSubmit,
  userId,
  onUserIdChange,
  search,
  archived,
  pending,
  feedback,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: () => void;
  userId: string;
  onUserIdChange: (value: string) => void;
  search: React.ComponentProps<typeof EntityCombobox>["search"];
  archived: boolean;
  pending: boolean;
  feedback:
    | { title: string; description: React.ReactNode; outcome?: string }
    | undefined;
}) {
  const t = useTranslations("participations");
  return (
    <Dialog
      open={open}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("surface.addRegistered")}</DialogTitle>
          <DialogDescription>{t("page.addUserDescription")}</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
          }}
        >
          <div className="space-y-2" data-testid="participation-user-picker">
            <span className="text-sm font-medium">
              {t("page.registeredUser")}
            </span>
            <EntityCombobox
              label={t("page.registeredUserLabel")}
              value={userId}
              onChange={onUserIdChange}
              search={search}
              searchBy={t("page.searchBy")}
              disabled={archived || pending}
            />
          </div>
          <Button
            data-testid="participation-add"
            disabled={pending || !userId || archived}
            type="submit"
          >
            {pending ? t("page.adding") : t("page.add")}
          </Button>
        </form>
        {feedback && (
          <Alert
            data-feedback-outcome={
              "outcome" in feedback ? feedback.outcome : undefined
            }
          >
            <AlertTitle>{feedback.title}</AlertTitle>
            <AlertDescription>{feedback.description}</AlertDescription>
          </Alert>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function ParticipantCoordination({
  partnershipId,
  context,
  description,
  project,
}: {
  partnershipId: string;
  context?: ProjectNavigationContext;
  description?: string;
  project?: Pick<
    Outputs["projects"]["get"],
    "country" | "location" | "startDate" | "endDate"
  >;
}) {
  const t = useTranslations("participations");
  const dateFormat = useDateFormat();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(
    orpcQuery.participations.listPartnership.queryOptions({
      input: { partnershipId },
      meta: { costTrackerORPC: true },
    }),
  );
  const [userId, setUserId] = useState("");
  const [email, setEmail] = useState("");
  // One shared Project-scope policy decides entry controls; the server enforces
  // it again per request, so a stale or forged decision confers no authority.
  const entryAccess = useParticipantEntryAccess(data.entryContext);
  const entryDenial = participantEntryDenialMessage(entryAccess);
  const [tab, setTab] = useState("participations");
  const [dialog, setDialog] = useState<"registered" | "invite" | null>(null);
  const reviews = useQuery(
    orpcQuery.duplicateReviews.list.queryOptions({
      input: { partnershipId },
      meta: { costTrackerORPC: true },
      retry: false,
      retryOnMount: false,
      staleTime: 30_000,
    }),
  );
  const [createdLink, setCreatedLink] = useState<{
    partnershipId: string;
    id: string;
    url: string;
  }>();
  const [entryFeedback, setEntryFeedback] = useState<
    | { title: string; description: React.ReactNode }
    | { title: string; outcome: "reopen-refused"; description: React.ReactNode }
  >();
  const searchOnboarded = (search: string) =>
    orpc.participations.searchOnboarded({ partnershipId, search });
  const [feedback, setFeedback] = useState<
    | ReturnType<typeof createFeedback>
    | ReturnType<typeof removeRefusalFeedback>
    | { title: string; description: React.ReactNode }
  >();
  const refresh = async () => {
    await queryClient.invalidateQueries({
      queryKey: orpcQuery.participations.listPartnership.queryKey({
        input: { partnershipId },
      }),
    });
    await queryClient.invalidateQueries({
      queryKey: orpcQuery.duplicateReviews.list.queryKey({
        input: { partnershipId },
      }),
    });
    await queryClient.invalidateQueries({
      queryKey: orpcQuery.participations.listOnboardingProgress.queryKey({
        input: { partnershipId },
      }),
    });
  };
  const entryError = (error: unknown) =>
    setEntryFeedback({
      title: t("feedback.entryUnavailable"),
      description: <ErrorPresentation error={error} />,
    });
  const deliveryFeedback = (delivery: "sent" | "failed" | "already-issued") => {
    setEntryFeedback(invitationDeliveryFeedback(delivery, t));
  };
  const issueInvitation = useMutation({
    mutationFn: () =>
      orpc.participantOnboarding.issueInvitation({ partnershipId, email }),
    onSuccess: async (result) => {
      deliveryFeedback(result.delivery);
      await refresh();
    },
    onError: entryError,
  });
  const reissueInvitation = useMutation({
    mutationFn: (invitationEmail: string) =>
      orpc.participantOnboarding.reissueInvitation({
        partnershipId,
        email: invitationEmail,
      }),
    onSuccess: async (result) => {
      deliveryFeedback(result.delivery);
      await refresh();
    },
    onError: entryError,
  });
  const createLink = useMutation({
    mutationFn: () =>
      orpc.participantOnboarding.createRegistrationLink({ partnershipId }),
    onSuccess: async ({ id, secret }) => {
      setCreatedLink({
        partnershipId,
        id,
        url: `${window.location.origin}/participant-links/${encodeURIComponent(id)}?secret=${encodeURIComponent(secret)}`,
      });
      setEntryFeedback({
        title: t("feedback.linkCreated"),
        description: t("feedback.copyLinkNow"),
      });
      await refresh();
    },
    onError: entryError,
  });
  const closeInvitation = useMutation({
    mutationFn: (invitationId: string) =>
      orpc.participantOnboarding.setInvitationOpen({ invitationId, open: false }),
    onSuccess: async () => {
      setEntryFeedback({
        title: t("feedback.invitationClosed"),
        description: t("feedback.invitationClosedDescription"),
      });
      await refresh();
    },
    onError: entryError,
  });
  const closeLink = useMutation({
    mutationFn: (id: string) =>
      orpc.participantOnboarding.setRegistrationLinkOpen({ id, open: false }),
    onSuccess: async (_result, id) => {
      setCreatedLink((current) => (current?.id === id ? undefined : current));
      setEntryFeedback({
        title: t("feedback.linkClosed"),
        description: t("feedback.linkClosedDescription"),
      });
      await refresh();
    },
    onError: entryError,
  });
  const reopenLink = useMutation({
    mutationFn: (id: string) =>
      orpc.participantOnboarding.setRegistrationLinkOpen({ id, open: true }),
    onSuccess: async () => {
      setEntryFeedback({
        title: t("feedback.linkReopened"),
        description: t("feedback.linkReopenedDescription"),
      });
      await refresh();
    },
    onError: (error) => {
      if (
        error instanceof ORPCError &&
        getSafeErrorSituation(error)?.reason === "REGISTRATION_CLAIM_LOCKED"
      ) {
        setEntryFeedback({
          title: t("feedback.reopenRefused"),
          outcome: "reopen-refused",
          description: <ErrorPresentation error={error} />,
        });
      } else entryError(error);
    },
  });
  const removeParticipation = useMutation({
    mutationFn: (id: string) => orpc.participations.remove({ partnershipId, id }),
    onSuccess: async () => {
      setFeedback({
        title: t("feedback.participationRemoved"),
        description: t("feedback.listRefreshed"),
      });
      await refresh();
    },
    onError: (error) => {
      setFeedback(removeRefusalFeedback(error, t));
    },
  });
  const create = useMutation({
    mutationFn: () => orpc.participations.create({ partnershipId, userId }),
    onSuccess: async () => {
      setUserId("");
      setDialog(null);
      setFeedback({
        title: t("feedback.participationAdded"),
        description: t("feedback.listRefreshed"),
      });
      await refresh();
    },
    onError: async (error) => {
      setFeedback(createFeedback(error, t));
      await refresh();
    },
  });

  const counts = {
    participations: data.participations.length,
    invitations: data.invitations.length + data.registrationLinks.length,
    organizers: data.organizerCount,
    duplicates: reviews.data?.length,
  };
  return (
    <section
      data-testid="project-participations"
      className="min-w-0"
      aria-label={t("page.label")}
      data-entry-denial={entryAccess.permitted ? undefined : entryAccess.reason}
    >
      <ProtectedPageLayout
        header={
          <ProtectedRouteHeader
            page="participations"
            context={context}
            description={description}
            rightButton={
              entryAccess.permitted ? (
                <AddActionsMenu
                  compact
                  label={t("surface.addPerson")}
                  testId="participation-actions-menu"
                  disabled={data.projectArchived}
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
        <div className="space-y-4">
          <ParticipationProjectHeader
            name={data.projectName}
            organizations={[
              {
                label: t("page.hosting"),
                names: [data.organizationNames.host],
                kind: "host",
              },
            ]}
            location={
              project && (
                <CountryValue code={project.country} place={project.location} />
              )
            }
            period={
              project &&
              dateFormat.range(project.startDate, project.endDate, "date.long")
            }
            status={
              <ProjectArchiveBadge
                status={data.projectArchived ? "archived" : "active"}
              />
            }
            metrics={[]}
          />
          {data.projectArchived && (
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <span>{t("app.archiveReadOnly")}</span>
              {archivedExplanation(data.projectArchived, entryAccess.permitted)}
            </div>
          )}
        </div>
      </ProtectedPageLayout>
      <RegisteredParticipantDialog
        open={dialog === "registered"}
        onClose={() => setDialog(null)}
        onSubmit={() => {
          setFeedback(undefined);
          create.mutate();
        }}
        userId={userId}
        onUserIdChange={setUserId}
        search={searchOnboarded}
        archived={data.projectArchived}
        pending={create.isPending}
        feedback={feedback}
      />
      <Dialog
        open={dialog === "invite"}
        onOpenChange={(open) => {
          if (!open) setDialog(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("surface.inviteEmail")}</DialogTitle>
            <DialogDescription>
              {t("page.invitationsDescription")}
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              setEntryFeedback(undefined);
              issueInvitation.mutate();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="participant-invitation-email">
                {t("page.inviteeEmail")}
              </Label>
              <input
                id="participant-invitation-email"
                data-testid="participant-invitation-email"
                className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
            <Button
              data-testid="send-participant-invitation"
              disabled={issueInvitation.isPending || data.projectArchived}
              type="submit"
            >
              {t("page.sendInvitation")}
            </Button>
          </form>
          {entryFeedback && (
            <Alert data-invitation-delivery={issueInvitation.data?.delivery}>
              <AlertTitle>{entryFeedback.title}</AlertTitle>
              <AlertDescription>{entryFeedback.description}</AlertDescription>
            </Alert>
          )}
        </DialogContent>
      </Dialog>
      <SectionTabsWrapper>
        <SectionTabs
          value={tab}
          onValueChange={(value) => {
            if (value) setTab(value);
          }}
        >
          <ParticipationTabTriggers counts={counts} />
          <SectionTabsContent value="participations">
            {feedback && dialog === null && (
              <Alert
                data-feedback-outcome={
                  "outcome" in feedback ? feedback.outcome : undefined
                }
              >
                <AlertTitle>{feedback.title}</AlertTitle>
                <AlertDescription>{feedback.description}</AlertDescription>
              </Alert>
            )}
            <fieldset disabled={data.projectArchived}>
              <JoinedParticipants
                key={String(data.projectArchived)}
                data={data}
                partnershipId={partnershipId}
                entryAccess={entryAccess}
                removeParticipation={removeParticipation}
                setFeedback={setFeedback}
              />
            </fieldset>
          </SectionTabsContent>
          <SectionTabsContent value="invitations">
            <div className="space-y-4">
              {entryFeedback && (
                <Alert
                  data-reissue-delivery={reissueInvitation.data?.delivery}
                  data-link-creation-status={createLink.status}
                  data-entry-outcome={
                    "outcome" in entryFeedback ? entryFeedback.outcome : undefined
                  }
                >
                  <AlertTitle>{entryFeedback.title}</AlertTitle>
                  <AlertDescription>{entryFeedback.description}</AlertDescription>
                </Alert>
              )}
              <div className="space-y-8 divide-y divide-border">
                <fieldset className="pb-8" disabled={data.projectArchived}>
                  <ParticipantInvitations
                    data={data}
                    entryAccess={entryAccess}
                    reissueInvitation={reissueInvitation}
                    closeInvitation={closeInvitation}
                    entryDenial={entryDenial}
                  />
                </fieldset>
                <ParticipantRegistrationLinks
                  data={data}
                  entryAccess={{
                    permitted: entryAccess.permitted && !data.projectArchived,
                  }}
                  closeLink={closeLink}
                  reopenLink={reopenLink}
                  entryDenial={entryDenial}
                  setEntryFeedback={setEntryFeedback}
                >
                  {entryAccess.permitted && (
                    <Button
                      data-testid="create-registration-link"
                      type="button"
                      variant="outline"
                      disabled={createLink.isPending || data.projectArchived}
                      onClick={() => {
                        setEntryFeedback(undefined);
                        createLink.mutate();
                      }}
                    >
                      {t("page.createLink")}
                    </Button>
                  )}
                  {createdLink?.partnershipId === partnershipId && (
                    <div className="min-w-0 space-y-2">
                      <Label htmlFor="new-participant-link">
                        {t("page.newLink")}
                      </Label>
                      <div className="flex flex-wrap gap-2">
                        <input
                          id="new-participant-link"
                          data-testid="new-registration-link"
                          className="h-9 min-w-0 flex-1 rounded-md border bg-background px-3 text-sm"
                          readOnly
                          value={createdLink.url}
                          onFocus={(event) => event.currentTarget.select()}
                        />
                        <Button
                          type="button"
                          variant="outline"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(
                                createdLink.url,
                              );
                              setEntryFeedback({
                                title: t("surface.copied"),
                                description: "",
                              });
                            } catch {
                              setEntryFeedback({
                                title: t("surface.copyFailed"),
                                description: t("surface.copyManually"),
                              });
                            }
                          }}
                        >
                          {t("surface.copy")}
                        </Button>
                      </div>
                    </div>
                  )}
                </ParticipantRegistrationLinks>
              </div>
            </div>
          </SectionTabsContent>
          <SectionTabsContent value="organizers">
            {entryAccess.permitted && data.organizerCount != null ? (
              <PartnerCoordinatorControls
                key={String(data.projectArchived)}
                partnershipId={partnershipId}
                archived={data.projectArchived}
              />
            ) : (
              <p data-testid="group-organizer-unavailable">
                {entryDenial ?? t("groupOrganizer.unavailable")}
              </p>
            )}
          </SectionTabsContent>
          <SectionTabsContent value="duplicates">
            <ReviewTasks
              partnershipId={partnershipId}
              canMutate={entryAccess.permitted}
              archived={data.projectArchived}
            />
          </SectionTabsContent>
        </SectionTabs>
      </SectionTabsWrapper>
    </section>
  );
}
