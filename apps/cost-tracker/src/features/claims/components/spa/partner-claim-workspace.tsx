"use client";

import { useTranslations } from "@greendex/i18n/client";
import { useQueryClient, useSuspenseQueries } from "@tanstack/react-query";
import { Suspense, useCallback, useEffect, useRef } from "react";

import { claimSubmissionAction } from "@/features/claims/claim-lifecycle";
import { ClaimErrorAlert } from "@/features/claims/components/spa/claim-form-controls";
import { ClaimHistory } from "@/features/claims/components/spa/claim-history";
import { PartnerClaimCosts } from "@/features/claims/components/spa/partner-claim-costs";
import { PartnerClaimJourneys } from "@/features/claims/components/spa/partner-claim-journeys";
import { PartnerClaimParticipants } from "@/features/claims/components/spa/partner-claim-participants";
import { PartnerClaimPayout } from "@/features/claims/components/spa/partner-claim-payout";
import { PartnerClaimProofs } from "@/features/claims/components/spa/partner-claim-proofs";
import { partnerClaimViewState } from "@/features/claims/components/spa/partner-claim-state";
import { PartnerClaimSubmission } from "@/features/claims/components/spa/partner-claim-submission";
import {
  PartnerClaimNotices,
  PartnerClaimSummary,
} from "@/features/claims/components/spa/partner-claim-summary";
import { useOrganizationSwitchBlocked } from "@/features/organizations/organization-switch";
import { useParticipantEntryAccess } from "@/features/participant-onboarding/hooks/use-participant-entry-access";
import {
  workspacePolicy,
  type Partner,
} from "@/features/participations/components/spa/workspace-data";
import { orpcQuery } from "@/lib/orpc/orpc";

export function PartnerClaimWorkspace({ project }: { project: Partner }) {
  const switching = useOrganizationSwitchBlocked();
  if (switching) return <PartnerClaimWorkspaceLoading />;
  return (
    <Suspense fallback={<PartnerClaimWorkspaceLoading />}>
      <PartnerClaimData
        key={`${project.id}-${project.partnership.id}`}
        project={project}
      />
    </Suspense>
  );
}

function PartnerClaimWorkspaceLoading() {
  const t = useTranslations("claims");
  return (
    <div
      data-testid="partner-claim-workspace-loading"
      aria-busy="true"
      className="grid w-full gap-4 rounded-xl border border-border p-4"
    >
      <span>{t("loading.workspace")}</span>
      <span aria-hidden className="h-3 w-2/3 rounded-sm bg-muted" />
      <span aria-hidden className="h-24 rounded-sm bg-muted/60" />
      <span aria-hidden className="h-24 rounded-sm bg-muted/60" />
    </div>
  );
}

function PartnerClaimData({ project }: { project: Partner }) {
  const client = useQueryClient();
  const statusHeading = useRef<HTMLHeadingElement>(null);
  const partnershipId = project.partnership.id;
  const input = { partnershipId };
  const options = { input, ...workspacePolicy } as const;
  const queries = useSuspenseQueries({
    queries: [
      orpcQuery.claims.getDraft.queryOptions(options),
      orpcQuery.claims.listPayoutAccounts.queryOptions(options),
      orpcQuery.participations.listForClaim.queryOptions(options),
      orpcQuery.journeys.list.queryOptions(options),
      orpcQuery.costs.list.queryOptions(options),
      orpcQuery.documents.list.queryOptions(options),
      orpcQuery.claims.previewSubmission.queryOptions(options),
      orpcQuery.claims.getHistory.queryOptions(options),
    ],
  });
  const [
    draftQuery,
    payoutQuery,
    peopleQuery,
    journeysQuery,
    costsQuery,
    documentsQuery,
    previewQuery,
    historyQuery,
  ] = queries;
  const draft = draftQuery.data;
  const payout = payoutQuery.data;
  const people = peopleQuery.data;
  const journeys = journeysQuery.data;
  const costs = costsQuery.data;
  const documents = documentsQuery.data;
  const preview = previewQuery.data;
  const history = historyQuery.data;
  // Writes use the strict decision, so session revalidation pauses them.
  const access = useParticipantEntryAccess(people.entryContext);
  // Mounting keeps the open editor during session revalidation.
  const retainedAccess = useParticipantEntryAccess(people.entryContext, {
    allowBackgroundRefetch: true,
  });
  const accessGranted = retainedAccess.permitted && !peopleQuery.isError;
  const authorized =
    access.permitted && !peopleQuery.isError && !peopleQuery.isFetching;
  const archived = project.archived || people.projectArchived;
  const state = partnerClaimViewState(draft?.status, archived, authorized);
  // Temporary participant refetches pause writes without closing an open
  // Journey editor; only a lock or lost access removes it.
  const editableState = partnerClaimViewState(
    draft?.status,
    archived,
    accessGranted,
  );
  const submissionVisible = editableState.editable;
  const refetchError = queries.find((query) => query.isRefetchError);

  const refresh = useCallback(async () => {
    const input = { partnershipId };
    await Promise.all([
      ...[
        orpcQuery.claims.getDraft,
        orpcQuery.claims.getHistory,
        orpcQuery.claims.previewSubmission,
        orpcQuery.claims.listPayoutAccounts,
        orpcQuery.participations.listForClaim,
        orpcQuery.journeys.list,
        orpcQuery.costs.list,
        orpcQuery.documents.list,
      ].map((query) =>
        client.invalidateQueries({ queryKey: query.queryKey({ input }) }),
      ),
      client.invalidateQueries({
        queryKey: orpcQuery.projects.get.key({ type: "query" }),
      }),
      client.invalidateQueries({
        queryKey: orpcQuery.projects.listPartner.key(),
      }),
    ]);
  }, [client, partnershipId]);

  useEffect(() => {
    const navigation = performance.getEntriesByType("navigation")[0] as
      | PerformanceNavigationTiming
      | undefined;
    if (navigation?.type === "back_forward") void refresh();
    function revalidateRestoredPage(event: PageTransitionEvent) {
      if (event.persisted) void refresh();
    }
    window.addEventListener("pageshow", revalidateRestoredPage);
    return () => window.removeEventListener("pageshow", revalidateRestoredPage);
  }, [refresh]);

  const focusAfterSubmit = useCallback(() => statusHeading.current, []);

  return (
    <article
      data-testid="partner-claim-workspace"
      data-partnership-id={partnershipId}
      data-claim-status={draft?.status ?? "none"}
      data-project-archived={project.archived || undefined}
      className="@container/claim grid w-full min-w-0 gap-4 text-sm"
    >
      <PartnerClaimSummary
        project={project}
        draft={draft}
        preview={preview}
        organizationNames={people.organizationNames}
        history={history}
        statusHeading={statusHeading}
      />
      {refetchError && <ClaimErrorAlert error={{ error: refetchError.error }} />}
      <PartnerClaimNotices
        draft={draft}
        history={history}
        archived={archived}
        locked={state.locked}
      />
      <PartnerClaimPayout
        partnershipId={partnershipId}
        organizationId={people.entryContext.partnerOrganizationId}
        draft={draft}
        payout={payout}
        editable={state.editable}
        authorized={authorized}
        archived={archived}
        refresh={refresh}
      />
      <PartnerClaimParticipants participants={people.participations} />
      <PartnerClaimJourneys
        partnershipId={partnershipId}
        participants={people.participations}
        journeys={journeys}
        canAdd={editableState.canAddJourney}
        canEdit={editableState.canEditJourney}
        writesPaused={!authorized}
        refresh={refresh}
      />
      {draft && (
        <>
          <PartnerClaimCosts
            partnershipId={partnershipId}
            participants={people.participations}
            entries={costs.entries}
            documents={documents}
            editable={state.canEditClaimData}
            refresh={refresh}
          />
          <PartnerClaimProofs
            partnershipId={partnershipId}
            entries={costs.entries}
            documents={documents}
            editable={state.canEditClaimData}
            refresh={refresh}
          />
        </>
      )}
      {draft && submissionVisible && preview && (
        <PartnerClaimSubmission
          partnershipId={partnershipId}
          draft={draft}
          preview={preview}
          action={claimSubmissionAction(draft?.status ?? null)}
          disabled={!state.editable}
          refresh={refresh}
          focusAfterSubmit={focusAfterSubmit}
        />
      )}
      {draft && <ClaimHistory events={history} />}
    </article>
  );
}
