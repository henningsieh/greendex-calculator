"use client";
import { useTranslations } from "@greendex/i18n/client";
import { useQuery } from "@tanstack/react-query";
import { Input } from "@ui-sdk/react/input";
import { useState } from "react";

import { participantRegistrationLinkPath, shareableEntryUrl } from "@/app/paths";
import { env } from "@/env";
import { isStaffOrganizationRole } from "@/features/organizations/staff-eligibility";
import { orpc, orpcQuery } from "@/lib/orpc/orpc";
import type { Outputs } from "@/lib/orpc/router";
import { Count } from "@/ui-sdk/data-value";
import { FilterSelect } from "@/ui-sdk/filter-select";
import { ListButton } from "@/ui-sdk/list-controls";

import {
  Disclosure,
  ConfirmRemovalButton,
  field,
  LoadError,
  primary,
  ShareLink,
} from "./panel-controls";
import { PartnerTasksSkeleton } from "./partner-tasks-skeleton";
import {
  type Roster,
  useWorkspaceAction,
  workspacePolicy,
} from "./workspace-data";

type Scope = { partnershipId: string; editable: boolean };
export function Invitations({
  partnershipId,
  data,
  editable,
}: Scope & { data: Roster }) {
  const t = useTranslations("participations");
  const action = useWorkspaceAction();
  const [email, setEmail] = useState("");
  const [fresh, setFresh] = useState<{ id: string; url: string }>();
  function invite(address: string, reissue = false) {
    action.mutate(async () => {
      const input = { partnershipId, email: address.trim() };
      const result = reissue
        ? await orpc.participantOnboarding.reissueInvitation(input)
        : await orpc.participantOnboarding.issueInvitation(input);
      if (!reissue) setEmail("");
      if (result.delivery === "sent") return t("feedback.invitationSent");
      if (result.delivery === "failed")
        return {
          type: "warning" as const,
          title: t("feedback.deliveryFailedDescription"),
        };
      return { type: "info" as const, title: t("feedback.reissueToResend") };
    });
  }
  return (
    <>
      <p className="text-xs text-muted-foreground">
        {t("invitations.description")}
      </p>
      {editable && (
        <div className="flex gap-2">
          <Input
            type="email"
            placeholder={t("page.inviteeEmail")}
            aria-label={t("page.inviteeEmail")}
            className={field}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <ListButton
            className={primary}
            disabled={action.isPending || !email.trim()}
            onClick={() => invite(email)}
          >
            {t("page.sendInvitation")}
          </ListButton>
        </div>
      )}
      {!data.invitations.length && <p>{t("invitations.empty")}</p>}
      {data.invitations.map((i) => (
        <div key={i.invitationId} className="border-t border-border pt-3">
          <p>{i.email}</p>
          <p className="text-xs text-muted-foreground">
            {t(
              `invitations.statuses.${i.status === "pending" || i.status === "accepted" || i.status === "revoked" ? i.status : "unknown"}`,
            )}
          </p>
          {editable && i.status === "pending" && (
            <>
              <ListButton
                disabled={action.isPending}
                onClick={() => invite(i.email, true)}
              >
                {t("invitations.reissue")}
              </ListButton>
              <ListButton
                disabled={action.isPending}
                onClick={() =>
                  action.mutate(async () => {
                    await orpc.participantOnboarding.setInvitationOpen({
                      invitationId: i.invitationId,
                      open: false,
                    });
                    return t("feedback.invitationClosed");
                  })
                }
              >
                {t("invitations.close")}
              </ListButton>
            </>
          )}
        </div>
      ))}
      <h5 className="pt-3 font-semibold">{t("links.title")}</h5>
      <p className="text-xs text-muted-foreground">{t("links.description")}</p>
      {editable && (
        <>
          <ListButton
            className="border-border"
            disabled={action.isPending}
            onClick={() =>
              action.mutate(async () => {
                const { id, secret } =
                  await orpc.participantOnboarding.createRegistrationLink({
                    partnershipId,
                  });
                setFresh({
                  id,
                  url: shareableEntryUrl(
                    participantRegistrationLinkPath(id),
                    secret,
                    env.NEXT_PUBLIC_BASE_URL,
                  ),
                });
                return t("feedback.copyLinkNow");
              })
            }
          >
            {t("page.createLink")}
          </ListButton>
          {fresh && (
            <ShareLink key={fresh.id} label={t("page.newLink")} url={fresh.url} />
          )}
        </>
      )}
      {!data.registrationLinks.length && <p>{t("links.empty")}</p>}
      {data.registrationLinks.map((link) => (
        <div key={link.id} className="border-t border-border pt-3">
          <p className="font-mono text-xs">{link.id}</p>
          {t(link.enabled ? "links.open" : "links.closed")}
          {editable && (
            <ListButton
              disabled={action.isPending}
              onClick={() =>
                action.mutate(async () => {
                  await orpc.participantOnboarding.setRegistrationLinkOpen({
                    id: link.id,
                    open: !link.enabled,
                  });
                  if (fresh?.id === link.id) setFresh(undefined);
                  return t(
                    link.enabled
                      ? "feedback.linkClosed"
                      : "feedback.linkReopened",
                  );
                })
              }
            >
              {t(link.enabled ? "links.close" : "links.reopen")}
            </ListButton>
          )}
        </div>
      ))}
    </>
  );
}

export function Organizers({ partnershipId, editable }: Scope) {
  const t = useTranslations("participations");
  const action = useWorkspaceAction();
  const query = useQuery(
    orpcQuery.organizations.listMembers.queryOptions({
      input: {},
      ...workspacePolicy,
    }),
  );
  if (query.isError) return <LoadError query={query} />;
  if (!query.data) return <PartnerTasksSkeleton />;
  const eligible = query.data.members.filter((member) =>
    isStaffOrganizationRole(member.role),
  );
  return (
    <>
      <p className="text-xs text-muted-foreground">
        {t("groupOrganizer.description")}
      </p>
      {!eligible.length && <p>{t("groupOrganizer.noEligible")}</p>}
      {eligible.map((member) => {
        const input = { partnershipId, userId: member.userId };
        return (
          <div key={member.userId}>
            <p>{member.name}</p>
            <p className="text-xs text-muted-foreground">{member.email}</p>
            {editable && (
              <>
                <ListButton
                  disabled={action.isPending}
                  onClick={() =>
                    action.mutate(async () => {
                      await orpc.projectPartnerships.assignPartnerCoordinator(
                        input,
                      );
                      return t("groupOrganizer.assigned");
                    })
                  }
                >
                  {t("groupOrganizer.assign")}
                </ListButton>
                <ConfirmRemovalButton
                  pending={action.isPending}
                  label={t("groupOrganizer.revoke")}
                  title={t("confirmations.revokeOrganizer.title")}
                  confirmText={t("confirmations.revokeOrganizer.execute")}
                  description={t("confirmations.revokeOrganizer.description", {
                    user: member.email,
                  })}
                  onConfirm={() =>
                    action.mutate(async () => {
                      await orpc.projectPartnerships.removePartnerCoordinator(
                        input,
                      );
                      return t("groupOrganizer.revoked");
                    })
                  }
                />
              </>
            )}
          </div>
        );
      })}
    </>
  );
}

export function Reviews({ partnershipId, editable }: Scope) {
  const t = useTranslations("participations");
  const query = useQuery(
    orpcQuery.duplicateReviews.list.queryOptions({
      input: { partnershipId },
      ...workspacePolicy,
    }),
  );
  return (
    <Disclosure
      title={t("page.reviewTasks")}
      meta={query.data && <Count value={query.data.length} />}
    >
      {query.isError ? (
        <LoadError query={query} />
      ) : !query.data ? (
        <PartnerTasksSkeleton />
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            {t("page.reviewTasksDescription")}
          </p>
          {!query.data.length && <p>{t("review.empty")}</p>}
          {query.data.map((task) => (
            <Review key={task.id} task={task} editable={editable} />
          ))}
        </>
      )}
    </Disclosure>
  );
}
type Task = Outputs["duplicateReviews"]["list"][number];
const decisions = ["same_person", "distinct_persons", "dismiss"] as const;
function Review({ task, editable }: { task: Task; editable: boolean }) {
  const t = useTranslations("participations");
  const [decision, setDecision] =
    useState<NonNullable<Task["decision"]>>("same_person");
  const action = useWorkspaceAction();
  const input = { id: task.id, partnershipId: task.partnershipId };
  return (
    <div className="space-y-2 border-t border-border pt-3">
      <p>
        {task.candidateEmail} · {t(`review.status.${task.status}`)}
      </p>
      <p className="text-xs text-muted-foreground">
        {t("review.existingParticipation")} {task.existingParticipationId}
      </p>
      {task.assignedToUserId && (
        <p className="text-xs">
          {t("review.assignedUser")} {task.assignedToUserId}
        </p>
      )}
      {task.decision && <p>{t(`review.decisions.${task.decision}`)}</p>}
      {editable && task.status === "open" && (
        <ListButton
          disabled={action.isPending}
          className="border-border"
          onClick={() =>
            action.mutate(async () => {
              await orpc.duplicateReviews.assign(input);
              return t("review.assignedFeedback");
            })
          }
        >
          {t("review.assignToMe")}
        </ListButton>
      )}
      {editable && task.status === "assigned" && (
        <>
          <FilterSelect
            testId="review-decision"
            ariaLabel={t("review.decision")}
            options={decisions.map((value) => ({
              value,
              label: t(`review.decisions.${value}`),
            }))}
            value={decision}
            onChange={setDecision}
          />
          <ListButton
            disabled={action.isPending}
            className="border-border"
            onClick={() =>
              action.mutate(async () => {
                await orpc.duplicateReviews.resolve({
                  ...input,
                  decision,
                  survivorParticipationId: task.existingParticipationId,
                });
                return t("review.resolvedFeedback");
              })
            }
          >
            {t("review.resolve")}
          </ListButton>
        </>
      )}
    </div>
  );
}
